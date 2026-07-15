import { spawn } from 'node:child_process'
import { compileFunction, runInNewContext } from 'node:vm'
import { evaluateCondition } from '../condition.ts'
import {
  buildAiPrompt,
  getByPath,
  interpolate,
  resolveExpr,
  safeJson,
  stringifyValue,
} from '../expression.ts'
import { HTTP_MAX_RESPONSE_BYTES, MAX_SUBWORKFLOW_DEPTH, NO_BRANCH } from '../constants.ts'
import type {
  InterpScope,
  NodeOutcome,
  WorkflowCustomModuleV1,
  WorkflowNodeV1,
  WorkflowPayload,
  WorkflowSettingsV1,
  WorkflowV1,
} from '../types.ts'

export type NodeExecutorDeps = {
  settings: WorkflowSettingsV1
  workflows: WorkflowV1[]
  modules: WorkflowCustomModuleV1[]
  runWorkspace: string
  depth: number
  runVars: Record<string, unknown>
  runGraph: (
    workflow: WorkflowV1,
    triggerNodeId: string,
    initialPayload: WorkflowPayload,
    ctx: {
      depth: number
      loop?: { index: number; item: unknown; total: number }
      runVars?: Record<string, unknown>
    },
  ) => Promise<{
    status: 'success' | 'error'
    errorMessage: string
    output: WorkflowPayload
  }>
  runAiPrompt?: (prompt: string, opts: { model: string; providerId?: string; title: string }) => Promise<{ text: string; threadId?: string }>
  queryLlm?: (prompt: string, systemPrompt: string, model: string) => Promise<string>
  requestApproval?: (opts: {
    workflowId: string
    runId: string
    nodeId: string
    nodeName: string
    title: string
    instruction: string
  }) => Promise<'approved' | 'rejected'>
  generateImage?: (prompt: string, outputDir: string) => Promise<{ imagePath: string; mimeType: string }>
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let nextIndex = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++
      const item = items[index]
      if (item === undefined) continue
      results[index] = await fn(item, index)
    }
  })
  await Promise.all(workers)
  return results
}

async function readBodyCapped(response: Response, limit: number): Promise<string> {
  const text = await response.text()
  if (text.length > limit) throw new Error('Response body exceeds the 5MB limit.')
  return text
}

export async function runHttpNode(
  config: WorkflowNodeV1 & { type: 'http-request' },
  payload: WorkflowPayload,
  scope: InterpScope,
): Promise<NodeOutcome> {
  const url = interpolate(config.config.url, payload, scope).trim()
  const body = interpolate(config.config.body, payload, scope)
  const headers: Record<string, string> = {}
  for (const header of config.config.headers) {
    if (header.key) headers[header.key] = interpolate(header.value, payload, scope)
  }
  if (!url) {
    const template = config.config.url.trim()
    const hint =
      template.includes('$input.') || template.includes('json.')
        ? ` (upstream json: ${safeJson(payload.json)})`
        : ''
    throw new Error(`HTTP request URL is empty after resolving template ${JSON.stringify(template)}${hint}`)
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), config.config.timeoutMs)
  try {
    const response = await fetch(url, {
      method: config.config.method,
      headers,
      body: config.config.method === 'GET' ? undefined : body,
      signal: controller.signal,
    })
    const text = await readBodyCapped(response, HTTP_MAX_RESPONSE_BYTES)
    let json: unknown = text
    if (config.config.parseJson) {
      try {
        json = JSON.parse(text)
      } catch {
        json = { text, status: response.status }
      }
    } else {
      json = { text, status: response.status }
    }
    return {
      payload: { json, text },
      message: `HTTP ${response.status}`,
    }
  } finally {
    clearTimeout(timeout)
  }
}

export function runCodeNode(code: string, payload: WorkflowPayload): NodeOutcome {
  const fn = compileFunction(code, ['$json', '$text', 'JSON'], {
    parsingContext: runInNewContext('{}'),
  })
  const result = fn(payload.json, payload.text, JSON)
  const json = result ?? null
  return {
    payload: { json, text: safeJson(json) },
    message: 'code executed',
  }
}

export async function runCommandNode(
  language: 'python' | 'bash',
  code: string,
  payload: WorkflowPayload,
): Promise<NodeOutcome> {
  const cmd = language === 'python' ? 'python3' : 'bash'
  const args = language === 'python' ? ['-c', code] : ['-c', code]
  const input = safeJson(payload.json)
  const result = await new Promise<{ stdout: string; stderr: string; code: number }>((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', chunk => { stdout += String(chunk) })
    child.stderr.on('data', chunk => { stderr += String(chunk) })
    child.on('error', reject)
    child.on('close', code => resolve({ stdout, stderr, code: code ?? 1 }))
    child.stdin.write(input)
    child.stdin.end()
  })
  if (result.code !== 0) throw new Error(result.stderr || `Command failed with code ${result.code}`)
  let json: unknown = result.stdout.trim()
  try {
    json = JSON.parse(result.stdout)
  } catch {
    json = { text: result.stdout.trim() }
  }
  return {
    payload: { json, text: stringifyValue(json) },
    message: `${language} executed`,
  }
}

function findTrigger(workflow: WorkflowV1): WorkflowNodeV1 | undefined {
  return (
    workflow.nodes.find(n => n.type === 'manual-trigger') ??
    workflow.nodes.find(n => n.type === 'schedule-trigger') ??
    workflow.nodes.find(n => n.type === 'webhook-trigger')
  )
}

export async function executeNode(
  node: WorkflowNodeV1,
  payload: WorkflowPayload,
  inputs: WorkflowPayload[],
  scope: InterpScope,
  deps: NodeExecutorDeps,
  runRef?: { workflowId: string; runId: string },
): Promise<NodeOutcome> {
  switch (node.type) {
    case 'manual-trigger':
    case 'schedule-trigger':
    case 'webhook-trigger':
      return { payload, message: 'Triggered' }

    case 'ai-agent': {
      if (!deps.runAiPrompt) throw new Error('AI execution is not available')
      const prompt = buildAiPrompt(node.config.prompt, payload, scope)
      const model = node.config.model.trim() || deps.settings.model || 'default'
      const result = await deps.runAiPrompt(prompt, {
        model,
        providerId: node.config.providerId || deps.settings.providerId,
        title: `[Workflow] ${node.name || 'AI task'}`,
      })
      const text = result.text ?? ''
      return {
        payload: { json: { text }, text },
        message: text.slice(0, 120),
        threadId: result.threadId,
      }
    }

    case 'generate-image': {
      if (!deps.generateImage) {
        return {
          payload: { json: { stub: true, prompt: interpolate(node.config.prompt, payload, scope) }, text: 'image stub' },
          message: 'generate-image stub (no provider configured)',
        }
      }
      const prompt = interpolate(node.config.prompt, payload, scope)
      const outputDir = interpolate(node.config.outputDir, payload, scope) || 'images'
      const image = await deps.generateImage(prompt, outputDir)
      return {
        payload: { json: image, text: image.imagePath },
        message: `image saved: ${image.imagePath}`,
      }
    }

    case 'condition': {
      const matched = evaluateCondition(node.config, payload, scope)
      return { payload, message: matched ? 'true' : 'false', branch: matched ? 'true' : 'false' }
    }

    case 'switch': {
      for (let index = 0; index < node.config.rules.length; index += 1) {
        const rule = node.config.rules[index]
        if (rule && evaluateCondition(rule, payload, scope)) {
          return { payload, message: `case ${index + 1}`, branch: `case-${index}` }
        }
      }
      return {
        payload,
        message: node.config.fallback ? 'fallback' : 'no match',
        branch: node.config.fallback ? 'fallback' : NO_BRANCH,
      }
    }

    case 'filter': {
      const pass = evaluateCondition(node.config, payload, scope)
      return { payload, message: pass ? 'pass' : 'blocked', branch: pass ? undefined : NO_BRANCH }
    }

    case 'set-fields': {
      if (node.config.scope === 'run') {
        for (const field of node.config.fields) {
          const key = field.key.trim()
          if (key) deps.runVars[key] = interpolate(field.value, payload, scope)
        }
        return { payload, message: `set ${node.config.fields.length} run var(s)` }
      }
      const base =
        node.config.keepIncoming && payload.json && typeof payload.json === 'object' && !Array.isArray(payload.json)
          ? { ...(payload.json as Record<string, unknown>) }
          : {}
      for (const field of node.config.fields) {
        if (field.key.trim()) base[field.key.trim()] = interpolate(field.value, payload, scope)
      }
      return { payload: { json: base, text: safeJson(base) }, message: `${node.config.fields.length} fields` }
    }

    case 'code':
      return node.config.language === 'python' || node.config.language === 'bash'
        ? runCommandNode(node.config.language, node.config.code, payload)
        : runCodeNode(node.config.code, payload)

    case 'subworkflow': {
      if (deps.depth >= MAX_SUBWORKFLOW_DEPTH) throw new Error('Sub-workflow nesting is too deep.')
      const target = deps.workflows.find(w => w.id === node.config.workflowId)
      if (!target) throw new Error('Sub-workflow not found.')
      const trigger = findTrigger(target)
      if (!trigger) throw new Error('Sub-workflow has no trigger node.')
      const result = await deps.runGraph(target, trigger.id, payload, { depth: deps.depth + 1, runVars: deps.runVars })
      if (result.status === 'error') throw new Error(result.errorMessage || 'Sub-workflow failed.')
      return { payload: result.output, message: `ran ${target.name || 'sub-workflow'}` }
    }

    case 'loop': {
      if (deps.depth >= MAX_SUBWORKFLOW_DEPTH) throw new Error('Loop nesting is too deep.')
      const target = deps.workflows.find(w => w.id === node.config.workflowId)
      if (!target) throw new Error('Loop body workflow not found.')
      const trigger = findTrigger(target)
      if (!trigger) throw new Error('Loop body has no trigger node.')

      if (node.config.mode === 'foreach') {
        const source = node.config.arraySource?.trim()
        const raw = source ? resolveExpr(payload, source, scope) : payload.json
        const items = (Array.isArray(raw) ? raw : []).slice(0, node.config.maxIterations)
        const total = items.length
        let aborted = false
        const runItem = async (item: unknown, index: number): Promise<unknown> => {
          if (aborted) throw new Error('Loop aborted after an earlier item failed.')
          const itemPayload: WorkflowPayload = {
            json: item,
            text: typeof item === 'string' ? item : safeJson(item),
          }
          try {
            const result = await deps.runGraph(target, trigger.id, itemPayload, {
              depth: deps.depth + 1,
              loop: { index, item, total },
              runVars: deps.runVars,
            })
            if (result.status === 'error') throw new Error(result.errorMessage || 'Loop item failed.')
            return result.output.json
          } catch (error) {
            if (node.config.continueOnError) {
              return { error: error instanceof Error ? error.message : String(error) }
            }
            aborted = true
            throw error
          }
        }
        const outputs =
          node.config.execution === 'parallel'
            ? await mapWithConcurrency(items, node.config.concurrency ?? 4, runItem)
            : await (async () => {
                const acc: unknown[] = []
                for (let index = 0; index < items.length; index += 1) acc.push(await runItem(items[index], index))
                return acc
              })()
        const failures = outputs.filter(
          value => value && typeof value === 'object' && 'error' in (value as Record<string, unknown>),
        ).length
        return {
          payload: { json: outputs, text: safeJson(outputs) },
          message: `foreach ${total - failures}/${total}${node.config.execution === 'parallel' ? ' (parallel)' : ''}`,
        }
      }

      const stopCondition = {
        leftExpr: node.config.leftExpr,
        operator: node.config.operator,
        rightValue: node.config.rightValue,
        caseSensitive: node.config.caseSensitive,
      }
      let current = payload
      let iterations = 0
      let done = false
      while (iterations < node.config.maxIterations) {
        const result = await deps.runGraph(target, trigger.id, current, {
          depth: deps.depth + 1,
          loop: { index: iterations, item: current.json, total: node.config.maxIterations },
          runVars: deps.runVars,
        })
        iterations += 1
        if (result.status === 'error') throw new Error(result.errorMessage || 'Loop body failed.')
        current = result.output
        if (evaluateCondition(stopCondition, current, scope)) {
          done = true
          break
        }
      }
      const baseJson =
        current.json && typeof current.json === 'object' && !Array.isArray(current.json)
          ? { ...(current.json as Record<string, unknown>) }
          : { value: current.json }
      return {
        payload: { json: { ...baseJson, _iterations: iterations, _done: done }, text: current.text },
        message: `looped ${iterations}${done ? ' (done)' : ' (max)'}`,
      }
    }

    case 'merge': {
      if (node.config.mode === 'object') {
        const merged: Record<string, unknown> = {}
        for (const input of inputs) {
          if (input.json && typeof input.json === 'object' && !Array.isArray(input.json)) {
            Object.assign(merged, input.json as Record<string, unknown>)
          }
        }
        return { payload: { json: merged, text: safeJson(merged) }, message: `merged ${inputs.length}` }
      }
      const collected = inputs.map(input => input.json)
      return {
        payload: { json: collected, text: inputs.map(input => input.text).filter(Boolean).join('\n') },
        message: `merged ${inputs.length}`,
      }
    }

    case 'sort': {
      const items = Array.isArray(payload.json) ? [...(payload.json as unknown[])] : []
      const { field, order, numeric } = node.config
      items.sort((a, b) => {
        const av = field ? getByPath(a, field) : a
        const bv = field ? getByPath(b, field) : b
        const cmp = numeric
          ? (Number(av) || 0) - (Number(bv) || 0)
          : String(av ?? '').localeCompare(String(bv ?? ''))
        return order === 'desc' ? -cmp : cmp
      })
      return { payload: { json: items, text: safeJson(items) }, message: `sorted ${items.length}` }
    }

    case 'limit': {
      const items = Array.isArray(payload.json) ? (payload.json as unknown[]) : []
      const out = node.config.from === 'last' ? items.slice(-node.config.count) : items.slice(0, node.config.count)
      return { payload: { json: out, text: safeJson(out) }, message: `${out.length} items` }
    }

    case 'aggregate': {
      const items = Array.isArray(payload.json) ? (payload.json as unknown[]) : []
      const valueOf = (item: unknown): unknown => (node.config.field ? getByPath(item, node.config.field) : item)
      if (node.config.mode === 'sum') {
        const sum = items.reduce<number>((acc, item) => acc + (Number(valueOf(item)) || 0), 0)
        return { payload: { json: { sum }, text: safeJson({ sum }) }, message: `sum ${sum}` }
      }
      if (node.config.mode === 'join') {
        const text = items.map(item => stringifyValue(valueOf(item))).join(node.config.separator || ', ')
        return { payload: { json: { text }, text }, message: `joined ${items.length}` }
      }
      if (node.config.mode === 'collect') {
        const values = items.map(item => valueOf(item))
        return { payload: { json: { values }, text: safeJson({ values }) }, message: `collected ${values.length}` }
      }
      return {
        payload: { json: { count: items.length }, text: safeJson({ count: items.length }) },
        message: `count ${items.length}`,
      }
    }

    case 'http-request':
      return runHttpNode(node, payload, scope)

    case 'delay':
      await sleep(node.config.delayMs)
      return { payload, message: `Waited ${node.config.delayMs}ms` }

    case 'template': {
      const rendered = interpolate(node.config.template, payload, scope)
      if (node.config.outputMode === 'json') {
        let parsed: unknown
        let parsedOk = true
        try {
          parsed = JSON.parse(rendered)
        } catch {
          parsed = { text: rendered }
          parsedOk = false
        }
        return { payload: { json: parsed, text: rendered }, message: parsedOk ? 'formatted' : 'formatted (text fallback)' }
      }
      return { payload: { json: { text: rendered }, text: rendered }, message: 'formatted' }
    }

    case 'json': {
      if (node.config.mode === 'stringify') {
        const text = safeJson(payload.json)
        return { payload: { json: { text }, text }, message: 'stringified' }
      }
      try {
        const parsed = JSON.parse(payload.text) as unknown
        return { payload: { json: parsed, text: payload.text }, message: 'parsed' }
      } catch (error) {
        if (node.config.strict) {
          throw new Error(`JSON parse failed: ${error instanceof Error ? error.message : String(error)}`)
        }
        return { payload: { json: { text: payload.text }, text: payload.text }, message: 'parse fallback' }
      }
    }

    case 'output': {
      if (node.config.mode === 'text') {
        const text = interpolate(node.config.textTemplate, payload, scope)
        return { payload: { json: { text }, text }, message: 'output' }
      }
      if (node.config.mode === 'json') {
        const path = node.config.jsonPath.trim()
        const value = (path ? getByPath(payload.json, path) : payload.json) ?? null
        return { payload: { json: value, text: safeJson(value) }, message: 'output' }
      }
      return { payload, message: 'output' }
    }

    case 'parameter-extractor': {
      if (!deps.queryLlm) throw new Error('LLM query is not available')
      const source = interpolate(node.config.source, payload, scope)
      const fields = node.config.fields.map(f => `- ${f.key} (${f.type}): ${f.label}`).join('\n')
      const systemPrompt = node.config.instruction || 'Extract structured fields from the input.'
      const prompt = `${systemPrompt}\n\nInput:\n${source}\n\nFields:\n${fields}\n\nRespond with JSON only.`
      const model = node.config.model || deps.settings.model || 'default'
      const text = await deps.queryLlm(prompt, systemPrompt, model)
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        json = { text }
      }
      return { payload: { json, text: safeJson(json) }, message: 'extracted parameters' }
    }

    case 'question-classifier': {
      if (!deps.queryLlm) throw new Error('LLM query is not available')
      const source = interpolate(node.config.source, payload, scope)
      const categories = node.config.categories.map(c => `${c.id}: ${c.label}`).join('\n')
      const systemPrompt = node.config.instruction || 'Classify the input into one category id.'
      const prompt = `${systemPrompt}\n\nInput:\n${source}\n\nCategories:\n${categories}\n\nRespond with the category id only.`
      const model = node.config.model || deps.settings.model || 'default'
      const categoryId = (await deps.queryLlm(prompt, systemPrompt, model)).trim()
      const index = node.config.categories.findIndex(c => c.id === categoryId)
      const branch = index >= 0 ? `case-${index}` : node.config.categories.length ? 'fallback' : NO_BRANCH
      return {
        payload: { json: { categoryId, index }, text: categoryId },
        message: `classified: ${categoryId}`,
        branch,
      }
    }

    case 'human-approval': {
      if (!deps.requestApproval || !runRef) throw new Error('Human approval is not available')
      const decision = await deps.requestApproval({
        workflowId: runRef.workflowId,
        runId: runRef.runId,
        nodeId: node.id,
        nodeName: node.name,
        title: interpolate(node.config.title, payload, scope),
        instruction: interpolate(node.config.instruction, payload, scope),
      })
      if (decision === 'rejected') throw new Error('Approval rejected')
      return { payload, message: 'approved' }
    }

    case 'custom': {
      const module = deps.modules.find(m => m.id === node.config.moduleId)
      if (!module) throw new Error('Custom module not found')
      const $fields: Record<string, unknown> = {}
      for (const field of module.fields) {
        $fields[field.key] = node.config.values[field.key] ?? field.defaultValue
      }
      if (module.language === 'javascript') {
        const fn = compileFunction(module.code, ['$json', '$text', '$fields', 'JSON'], {
          parsingContext: runInNewContext('{}'),
        })
        const result = fn(payload.json, payload.text, $fields, JSON)
        const json = result ?? null
        return { payload: { json, text: safeJson(json) }, message: `ran module ${module.name}` }
      }
      throw new Error(`Custom module language ${module.language} not supported in this runtime`)
    }

    default:
      throw new Error(`Unsupported node type: ${(node as WorkflowNodeV1).type}`)
  }
}
