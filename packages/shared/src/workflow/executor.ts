import { randomUUID } from 'node:crypto'
import { evaluateCondition } from './condition.ts'
import {
  collectSecretValues,
  interpolate,
  redactSecrets,
  resolveEnv,
  resolveNodeInputs,
  safeJson,
} from './expression.ts'
import { executeNode, sleep, type NodeExecutorDeps } from './nodes/execute.ts'
import {
  MAX_NODE_EXECUTIONS,
  MAX_RUN_DURATION_MS,
  NO_BRANCH,
} from './constants.ts'
import type {
  InterpScope,
  NodeOutcome,
  WorkflowConnectionV1,
  WorkflowCustomModuleV1,
  WorkflowNodeRunResultV1,
  WorkflowNodeRunStatus,
  WorkflowNodeV1,
  WorkflowPayload,
  WorkflowRunStatus,
  WorkflowSettingsV1,
  WorkflowV1,
} from './types.ts'

export type RunGraphCallbacks = {
  onNodeStatus?: (workflowId: string, nodeId: string, status: WorkflowNodeRunStatus) => void
  onNodeResult?: (workflowId: string, result: WorkflowNodeRunResultV1) => void
  isCanceled?: (cancelId: string) => boolean
}

export type RunGraphContext = {
  settings: WorkflowSettingsV1
  workflows: WorkflowV1[]
  modules: WorkflowCustomModuleV1[]
  workspaceRoot: string
  statusWorkflowId?: string
  cancelId?: string
  runId?: string
  depth?: number
  workspaceOverride?: string
  loop?: { index: number; item: unknown; total: number }
  runVars?: Record<string, unknown>
  callbacks?: RunGraphCallbacks
  deps?: Partial<Pick<NodeExecutorDeps, 'runAiPrompt' | 'queryLlm' | 'requestApproval' | 'generateImage'>>
}

export type RunGraphResult = {
  status: WorkflowRunStatus
  errorMessage: string
  nodeResults: WorkflowNodeRunResultV1[]
  output: WorkflowPayload
  canonicalOutput?: unknown
}

function resolveRunWorkspace(
  workflow: WorkflowV1,
  workspaceRoot: string,
  triggerNodeId: string,
  payload: WorkflowPayload,
  scope: InterpScope,
): string {
  const trigger = workflow.nodes.find(n => n.id === triggerNodeId)
  if (trigger && (trigger.type === 'manual-trigger' || trigger.type === 'schedule-trigger' || trigger.type === 'webhook-trigger')) {
    const ws = interpolate(trigger.config.workspaceRoot, payload, scope)
    if (ws) return ws
  }
  return workspaceRoot
}

export async function runGraph(
  workflow: WorkflowV1,
  triggerNodeId: string,
  initialPayload: WorkflowPayload,
  ctx: RunGraphContext,
): Promise<RunGraphResult> {
  const depth = ctx.depth ?? 0
  const runVars = ctx.runVars ?? {}
  const env = resolveEnv(workflow.env)
  const runWorkspace =
    ctx.workspaceOverride?.trim() ||
    resolveRunWorkspace(workflow, ctx.workspaceRoot, triggerNodeId, initialPayload, { env, run: runVars, loop: ctx.loop })

  const setLive = (nodeId: string, status: WorkflowNodeRunStatus): void => {
    if (ctx.statusWorkflowId) ctx.callbacks?.onNodeStatus?.(ctx.statusWorkflowId, nodeId, status)
  }
  const isCanceled = (): boolean => (ctx.cancelId ? (ctx.callbacks?.isCanceled?.(ctx.cancelId) ?? false) : false)

  const nodeById = new Map(workflow.nodes.map(node => [node.id, node]))
  const outEdges = new Map<string, WorkflowConnectionV1[]>()
  const inEdges = new Map<string, WorkflowConnectionV1[]>()
  for (const edge of workflow.connections) {
    const outList = outEdges.get(edge.source) ?? []
    outList.push(edge)
    outEdges.set(edge.source, outList)
    const inList = inEdges.get(edge.target) ?? []
    inList.push(edge)
    inEdges.set(edge.target, inList)
  }

  const nodeResults: WorkflowNodeRunResultV1[] = []
  const delivered = new Set<string>()
  const prunedEdges = new Set<string>()
  const payloadByEdge = new Map<string, WorkflowPayload>()
  const settledNodes = new Set<string>()
  const readyQueue: string[] = []
  const deadline = Date.now() + MAX_RUN_DURATION_MS
  let executions = 0
  let status: WorkflowRunStatus = 'success'
  let errorMessage = ''
  let output = initialPayload
  let canonicalOutput: unknown

  const nodeOutputs: Record<string, WorkflowPayload> = {}
  const secretValues = collectSecretValues(ctx.workflows)
  const redact = (text: string): string => redactSecrets(secretValues, text)
  const scopeFor = (): InterpScope => ({ nodes: nodeOutputs, env, run: runVars, loop: ctx.loop })

  const incoming = (nodeId: string): WorkflowConnectionV1[] => inEdges.get(nodeId) ?? []
  const edgeResolved = (edge: WorkflowConnectionV1): boolean => delivered.has(edge.id) || prunedEdges.has(edge.id)
  const allResolved = (nodeId: string): boolean => incoming(nodeId).every(edgeResolved)
  const hasLiveInput = (nodeId: string): boolean => incoming(nodeId).some(edge => delivered.has(edge.id))
  const markReady = (nodeId: string): void => {
    if (!settledNodes.has(nodeId) && !readyQueue.includes(nodeId)) readyQueue.push(nodeId)
  }

  function pruneEdge(edge: WorkflowConnectionV1): void {
    if (delivered.has(edge.id) || prunedEdges.has(edge.id)) return
    prunedEdges.add(edge.id)
    settleTarget(edge.target)
  }

  function pruneNode(nodeId: string): void {
    if (settledNodes.has(nodeId)) return
    settledNodes.add(nodeId)
    for (const edge of outEdges.get(nodeId) ?? []) pruneEdge(edge)
  }

  function settleTarget(nodeId: string): void {
    if (settledNodes.has(nodeId) || !allResolved(nodeId)) return
    if (hasLiveInput(nodeId)) markReady(nodeId)
    else pruneNode(nodeId)
  }

  const handleActive = (outcome: NodeOutcome | null, sourceHandle: string): boolean => {
    if (!outcome || outcome.branch === undefined) return true
    return sourceHandle === outcome.branch
  }

  const runGraphInner = async (
    wf: WorkflowV1,
    triggerId: string,
    payload: WorkflowPayload,
    innerCtx: { depth: number; loop?: { index: number; item: unknown; total: number }; runVars?: Record<string, unknown> },
  ) => {
    const result = await runGraph(wf, triggerId, payload, {
      ...ctx,
      depth: innerCtx.depth,
      loop: innerCtx.loop,
      runVars: innerCtx.runVars ?? runVars,
    })
    return {
      status: result.status === 'error' ? ('error' as const) : ('success' as const),
      errorMessage: result.errorMessage,
      output: result.output,
    }
  }

  const nodeDeps: NodeExecutorDeps = {
    settings: ctx.settings,
    workflows: ctx.workflows,
    modules: ctx.modules,
    runWorkspace,
    depth,
    runVars,
    runGraph: runGraphInner,
    ...ctx.deps,
  }

  markReady(triggerNodeId)

  try {
    while (readyQueue.length > 0) {
      if (isCanceled()) {
        status = 'error'
        errorMessage = 'Canceled.'
        break
      }
      if (Date.now() > deadline) {
        status = 'error'
        errorMessage = 'Workflow exceeded the maximum run duration.'
        break
      }
      if (executions >= MAX_NODE_EXECUTIONS) {
        status = 'error'
        errorMessage = 'Workflow exceeded the maximum node count.'
        break
      }

      const nodeId = readyQueue.shift()
      if (!nodeId || settledNodes.has(nodeId)) continue
      const node = nodeById.get(nodeId)
      settledNodes.add(nodeId)
      if (!node) continue
      executions += 1

      const inputs = incoming(nodeId)
        .filter(edge => delivered.has(edge.id))
        .map(edge => payloadByEdge.get(edge.id))
        .filter((value): value is WorkflowPayload => Boolean(value))
      const primary = inputs[0] ?? (nodeId === triggerNodeId ? initialPayload : { json: {}, text: '' })

      let outcome: NodeOutcome | null
      if (node.disabled) {
        setLive(node.id, 'skipped')
        outcome = null
      } else {
        setLive(node.id, 'running')
        const nodeStartedAt = new Date()
        const inputJson = redact(safeJson(primary.json))
        const runningResult: WorkflowNodeRunResultV1 = {
          nodeId: node.id,
          status: 'running',
          startedAt: nodeStartedAt.toISOString(),
          finishedAt: '',
          message: '',
          outputJson: '',
          inputJson,
          retries: 0,
          threadId: '',
          error: '',
        }
        if (ctx.statusWorkflowId) ctx.callbacks?.onNodeResult?.(ctx.statusWorkflowId, runningResult)

        const maxRetries = node.retries ?? 0
        let attempt = 0
        let produced: NodeOutcome | null = null
        let lastError = ''

        while (true) {
          try {
            const baseScope = scopeFor()
            const nodeInputs = resolveNodeInputs(node, primary, baseScope)
            produced = await executeNode(
              node,
              primary,
              inputs.length ? inputs : [primary],
              nodeInputs ? { ...baseScope, input: nodeInputs } : baseScope,
              nodeDeps,
              ctx.statusWorkflowId && ctx.runId
                ? { workflowId: ctx.statusWorkflowId, runId: ctx.runId }
                : undefined,
            )
            break
          } catch (error) {
            lastError = error instanceof Error ? error.message : String(error)
            if (attempt < maxRetries) {
              attempt += 1
              if (node.retryDelayMs) await sleep(node.retryDelayMs)
              continue
            }
            const mode = node.onError ?? 'fail'
            if (mode === 'continue' || mode === 'fallback') {
              let fallback: unknown = null
              if (mode === 'fallback' && node.fallbackJson) {
                try {
                  fallback = JSON.parse(node.fallbackJson)
                } catch {
                  fallback = node.fallbackJson
                }
              }
              produced = {
                payload: { json: fallback, text: mode === 'fallback' ? safeJson(fallback) : '' },
                message: `error handled (${mode}): ${lastError}`,
              }
            }
            break
          }
        }

        if (produced) {
          const result: WorkflowNodeRunResultV1 = {
            nodeId: node.id,
            status: 'success',
            startedAt: nodeStartedAt.toISOString(),
            finishedAt: new Date().toISOString(),
            message: redact(produced.message),
            outputJson: redact(safeJson(produced.payload.json)),
            inputJson,
            retries: attempt,
            threadId: produced.threadId ?? '',
            error: lastError ? redact(lastError) : '',
          }
          nodeResults.push(result)
          if (ctx.statusWorkflowId) ctx.callbacks?.onNodeResult?.(ctx.statusWorkflowId, result)
          setLive(node.id, 'success')
          outcome = produced
          output = produced.payload
          nodeOutputs[node.id] = produced.payload
          if (node.type === 'output') canonicalOutput = produced.payload.json
        } else {
          const result: WorkflowNodeRunResultV1 = {
            nodeId: node.id,
            status: 'error',
            startedAt: nodeStartedAt.toISOString(),
            finishedAt: new Date().toISOString(),
            message: '',
            outputJson: '',
            inputJson,
            retries: attempt,
            threadId: '',
            error: redact(lastError),
          }
          nodeResults.push(result)
          if (ctx.statusWorkflowId) ctx.callbacks?.onNodeResult?.(ctx.statusWorkflowId, result)
          setLive(node.id, 'error')
          status = 'error'
          errorMessage = redact(lastError)
          break
        }
      }

      const outPayload = outcome ? outcome.payload : primary
      const edges = outEdges.get(node.id) ?? []
      for (const edge of edges) {
        if (handleActive(outcome, edge.sourceHandle || 'out')) {
          delivered.add(edge.id)
          payloadByEdge.set(edge.id, outPayload)
        } else {
          prunedEdges.add(edge.id)
        }
      }
      for (const edge of edges) settleTarget(edge.target)
    }
  } catch (error) {
    status = 'error'
    errorMessage = redact(error instanceof Error ? error.message : String(error))
  }

  return { status, errorMessage, nodeResults, output, canonicalOutput }
}

export function findManualTrigger(workflow: WorkflowV1): WorkflowNodeV1 | undefined {
  return workflow.nodes.find(n => n.type === 'manual-trigger' && !n.disabled)
}

export function createRunId(): string {
  return randomUUID()
}
