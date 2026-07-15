import type { InterpScope, WorkflowPayload } from './types.ts'

export function getByPath(value: unknown, path: string): unknown {
  if (!path) return value
  const parts = path.split('.')
  let current: unknown = value
  for (const part of parts) {
    if (current === null || current === undefined) return undefined
    if (typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

export function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? null)
  } catch {
    return String(value)
  }
}

export function stringifyValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return safeJson(value)
}

function readPath(payload: { json: unknown; text: string }, expr: string): unknown {
  const t = expr.trim()
  if (t === 'text') return payload.text
  if (t === 'json') return payload.json
  if (t.startsWith('json.')) return getByPath(payload.json, t.slice(5))
  return payload.text
}

export function resolveExpr(payload: WorkflowPayload, expr: string, scope?: InterpScope): unknown {
  const t = expr.trim()
  if (t.startsWith('$nodes.')) {
    const rest = t.slice('$nodes.'.length)
    const dot = rest.indexOf('.')
    const nodeId = dot === -1 ? rest : rest.slice(0, dot)
    const sub = dot === -1 ? '' : rest.slice(dot + 1)
    const np = scope?.nodes?.[nodeId]
    if (!np) return undefined
    if (!sub || sub === 'json') return np.json
    if (sub === 'text') return np.text
    return getByPath(np.json, sub.replace(/^json\.?/, ''))
  }
  if (t.startsWith('$input.')) {
    const rest = t.slice('$input.'.length)
    const dot = rest.indexOf('.')
    const key = dot === -1 ? rest : rest.slice(0, dot)
    const sub = dot === -1 ? '' : rest.slice(dot + 1)
    let base = scope?.input?.[key]
    // Typed node inputs win; otherwise manual-trigger / webhook fields live on payload.json.
    if (base === undefined && payload.json && typeof payload.json === 'object' && !Array.isArray(payload.json)) {
      base = (payload.json as Record<string, unknown>)[key]
    }
    return sub ? getByPath(base, sub) : base
  }
  if (t.startsWith('$env.')) return scope?.env?.[t.slice('$env.'.length)]
  if (t.startsWith('$run.')) {
    const rest = t.slice('$run.'.length)
    const dot = rest.indexOf('.')
    const key = dot === -1 ? rest : rest.slice(0, dot)
    const sub = dot === -1 ? '' : rest.slice(dot + 1)
    const base = scope?.run?.[key]
    return sub ? getByPath(base, sub) : base
  }
  if (t === '$loop.index') return scope?.loop?.index
  if (t === '$loop.total') return scope?.loop?.total
  if (t === '$loop.item' || t.startsWith('$loop.item.')) {
    const item = scope?.loop?.item
    const sub = t === '$loop.item' ? '' : t.slice('$loop.item.'.length)
    return sub ? getByPath(item, sub) : item
  }
  return readPath(payload, t)
}

export function interpolate(template: string, payload: WorkflowPayload, scope?: InterpScope): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, expr: string) =>
    stringifyValue(resolveExpr(payload, expr, scope)),
  )
}

export function hasInterpolation(template: string): boolean {
  return /\{\{\s*[^}]+?\s*\}\}/.test(template)
}

function meaningfulText(value: string): string {
  const trimmed = value.trim()
  return trimmed === '{}' || trimmed === '[]' || trimmed === 'null' ? '' : trimmed
}

export function buildUpstreamContext(payload: WorkflowPayload, inputs?: Record<string, unknown>): string {
  if (inputs && Object.keys(inputs).length > 0) {
    return Object.entries(inputs)
      .map(([key, value]) => `${key}: ${stringifyValue(value)}`)
      .join('\n')
      .trim()
  }
  const text = meaningfulText(payload.text ?? '')
  if (text) return text
  const json = payload.json
  if (json !== null && json !== undefined && typeof json !== 'object') return stringifyValue(json)
  return ''
}

export function buildAiPrompt(template: string, payload: WorkflowPayload, scope: InterpScope): string {
  const rendered = interpolate(template, payload, scope)
  if (hasInterpolation(template)) return rendered
  const context = buildUpstreamContext(payload, scope.input)
  if (!context) return rendered
  const base = rendered.trim()
  return base ? `${base}\n\n${context}` : context
}

export function resolveNodeInputs(
  node: { inputs?: { key: string; type: string; source: string }[] },
  payload: WorkflowPayload,
  scope: InterpScope,
): Record<string, unknown> | undefined {
  if (!node.inputs?.length) return undefined
  const out: Record<string, unknown> = {}
  for (const input of node.inputs) {
    const raw = resolveExpr(payload, input.source, scope)
    switch (input.type) {
      case 'number':
        out[input.key] = Number(raw) || 0
        break
      case 'boolean':
        out[input.key] = Boolean(raw)
        break
      case 'json':
        out[input.key] = typeof raw === 'string' ? (() => { try { return JSON.parse(raw) } catch { return raw } })() : raw
        break
      default:
        out[input.key] = stringifyValue(raw)
    }
  }
  return out
}

export function resolveEnv(envVars: { key: string; value: string; type: string }[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const entry of envVars) {
    if (!entry.key) continue
    switch (entry.type) {
      case 'number':
        out[entry.key] = Number(entry.value) || 0
        break
      case 'boolean':
        out[entry.key] = entry.value === 'true'
        break
      default:
        out[entry.key] = entry.value
    }
  }
  return out
}

export function redactSecrets(secrets: Set<string>, text: string): string {
  let out = text
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('***')
  }
  return out
}

export function collectSecretValues(workflows: { env: { key: string; value: string; type: string }[] }[]): Set<string> {
  const secrets = new Set<string>()
  for (const wf of workflows) {
    for (const entry of wf.env) {
      if (entry.type === 'secret' && entry.value) secrets.add(entry.value)
    }
  }
  return secrets
}
