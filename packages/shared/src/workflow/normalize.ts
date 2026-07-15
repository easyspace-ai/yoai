import {
  CONDITION_OPERATORS,
  DEFAULT_WEBHOOK_PORT,
  MAX_WORKFLOW_CONNECTIONS,
  MAX_WORKFLOW_HTTP_HEADERS,
  MAX_WORKFLOW_PRESETS,
  MAX_WORKFLOW_RUNS,
  PREVIOUS_WEBHOOK_PORT,
  WORKFLOW_HOOK_MODES,
  WORKFLOW_HOOK_PHASES,
  WORKFLOW_NODE_KINDS,
} from './constants.ts'
import type {
  WorkflowClassifierCategoryV1,
  WorkflowConditionOperator,
  WorkflowConnectionV1,
  WorkflowCustomModuleV1,
  WorkflowEnvVarV1,
  WorkflowFieldV1,
  WorkflowHookMode,
  WorkflowHookPhase,
  WorkflowHookTriggerV1,
  WorkflowHttpMethod,
  WorkflowInputFieldV1,
  WorkflowModuleFieldV1,
  WorkflowNodeInputType,
  WorkflowNodeInputV1,
  WorkflowNodeKind,
  WorkflowNodePresetV1,
  WorkflowNodeRunResultV1,
  WorkflowNodeRunStatus,
  WorkflowNodeV1,
  WorkflowRunStatus,
  WorkflowRunV1,
  WorkflowScheduleV1,
  WorkflowSettingsV1,
  WorkflowSwitchRuleV1,
  WorkflowTriggerScheduleKind,
  WorkflowV1,
  WorkflowWebhookMethod,
} from './types.ts'

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function asTrimmed(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback
}

function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function normalizePositiveInteger(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback
  return Math.min(max, Math.max(min, n))
}

function normalizeWorkflowWebhookPort(value: unknown, fallback: number): number {
  if (value === PREVIOUS_WEBHOOK_PORT) return fallback
  return normalizePositiveInteger(value, fallback, 1024, 65_535)
}

function normalizeWorkflowScheduleKind(value: unknown): WorkflowTriggerScheduleKind {
  if (value === 'interval' || value === 'daily' || value === 'at' || value === 'cron') return value
  return 'manual'
}

function normalizeConditionOperator(value: unknown): WorkflowConditionOperator {
  return CONDITION_OPERATORS.includes(value as WorkflowConditionOperator)
    ? (value as WorkflowConditionOperator)
    : 'contains'
}

function normalizeHttpMethod(value: unknown): WorkflowHttpMethod {
  const methods: WorkflowHttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
  return methods.includes(value as WorkflowHttpMethod) ? (value as WorkflowHttpMethod) : 'GET'
}

function normalizeWebhookPath(value: unknown): string {
  const raw = asTrimmed(value)
  if (!raw) return '/webhook'
  return raw.startsWith('/') ? raw : `/${raw}`
}

function normalizeWebhookMethod(value: unknown): WorkflowWebhookMethod {
  return value === 'GET' || value === 'POST' || value === 'PUT' || value === 'PATCH' || value === 'DELETE'
    ? value
    : 'ANY'
}

function normalizeWorkflowSchedule(value: unknown): WorkflowScheduleV1 {
  const s = record(value)
  return {
    kind: normalizeWorkflowScheduleKind(s.kind),
    everyMinutes: normalizePositiveInteger(s.everyMinutes, 60, 1, 10_080),
    timeOfDay: asTrimmed(s.timeOfDay, '09:00'),
    atTime: asTrimmed(s.atTime),
    cron: asTrimmed(s.cron),
  }
}

function normalizePosition(value: unknown): { x: number; y: number } {
  const p = record(value)
  const x = typeof p.x === 'number' && Number.isFinite(p.x) ? p.x : 0
  const y = typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : 0
  return { x, y }
}

function normalizeHttpHeaders(value: unknown): { key: string; value: string }[] {
  if (!Array.isArray(value)) return []
  return value
    .map(entry => {
      const r = record(entry)
      return { key: asTrimmed(r.key), value: asText(r.value) }
    })
    .filter(header => header.key)
    .slice(0, MAX_WORKFLOW_HTTP_HEADERS)
}

function normalizeFields(value: unknown): WorkflowFieldV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map(entry => {
      const r = record(entry)
      return { key: asTrimmed(r.key), value: asText(r.value) }
    })
    .filter(field => field.key)
    .slice(0, MAX_WORKFLOW_HTTP_HEADERS)
}

function normalizeSwitchRules(value: unknown): WorkflowSwitchRuleV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map(entry => {
      const r = record(entry)
      return {
        leftExpr: asText(r.leftExpr),
        operator: normalizeConditionOperator(r.operator),
        rightValue: asText(r.rightValue),
        caseSensitive: normalizeBoolean(r.caseSensitive, false),
      }
    })
    .slice(0, 20)
}

function normalizeNodeErrorFields(n: Record<string, unknown>) {
  const out: {
    onError?: 'continue' | 'fallback'
    retries?: number
    retryDelayMs?: number
    fallbackJson?: string
  } = {}
  if (n.onError === 'continue' || n.onError === 'fallback') out.onError = n.onError
  const retries = normalizePositiveInteger(n.retries, 0, 0, 10)
  if (retries > 0) out.retries = retries
  const delay = normalizePositiveInteger(n.retryDelayMs, 0, 0, 600_000)
  if (delay > 0) out.retryDelayMs = delay
  const fallback = asText(n.fallbackJson)
  if (fallback) out.fallbackJson = fallback
  return out
}

const NODE_INPUT_TYPES: WorkflowNodeInputType[] = ['text', 'number', 'boolean', 'json']

function normalizeNodeInputs(value: unknown): WorkflowNodeInputV1[] | undefined {
  if (!Array.isArray(value)) return undefined
  const inputs = value
    .map((entry): WorkflowNodeInputV1 => {
      const e = record(entry)
      const type = NODE_INPUT_TYPES.includes(e.type as WorkflowNodeInputType)
        ? (e.type as WorkflowNodeInputType)
        : 'text'
      return { key: asTrimmed(e.key), type, source: asText(e.source) }
    })
    .filter(input => input.key.length > 0)
    .slice(0, 30)
  return inputs.length ? inputs : undefined
}

const TRIGGER_INPUT_EXPR = /\{\{\s*\$input\.([a-zA-Z_]\w*)\s*\}\}/g

function migrateTriggerInputExprsInValue(value: unknown, triggerKeys: Set<string>): unknown {
  if (typeof value === 'string') {
    return value.replace(TRIGGER_INPUT_EXPR, (full, key: string) =>
      triggerKeys.has(key) ? `{{json.${key}}}` : full,
    )
  }
  if (Array.isArray(value)) return value.map(entry => migrateTriggerInputExprsInValue(entry, triggerKeys))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = migrateTriggerInputExprsInValue(v, triggerKeys)
    }
    return out
  }
  return value
}

function collectManualTriggerInputKeys(nodes: WorkflowNodeV1[]): Set<string> {
  const keys = new Set<string>()
  for (const node of nodes) {
    if (node.type !== 'manual-trigger') continue
    for (const field of node.config.inputSchema ?? []) {
      if (field.key) keys.add(field.key)
    }
  }
  return keys
}

function migrateTriggerInputExpressions(nodes: WorkflowNodeV1[]): WorkflowNodeV1[] {
  const triggerKeys = collectManualTriggerInputKeys(nodes)
  if (triggerKeys.size === 0) return nodes
  return nodes.map(node => ({
    ...node,
    config: migrateTriggerInputExprsInValue(node.config, triggerKeys) as WorkflowNodeV1['config'],
  }))
}

export function normalizeWorkflowInputSchema(value: unknown): WorkflowInputFieldV1[] {
  if (!Array.isArray(value)) return []
  const types = ['text', 'paragraph', 'number', 'boolean', 'select', 'json'] as const
  return value
    .map((entry): WorkflowInputFieldV1 => {
      const f = record(entry)
      const type = types.includes(f.type as (typeof types)[number]) ? (f.type as WorkflowInputFieldV1['type']) : 'text'
      return {
        key: asTrimmed(f.key),
        label: asTrimmed(f.label),
        type,
        required: normalizeBoolean(f.required, false),
        options: Array.isArray(f.options)
          ? f.options.map(option => asTrimmed(option)).filter(option => option.length > 0).slice(0, 50)
          : [],
        defaultValue: asText(f.defaultValue),
        description: asText(f.description),
      }
    })
    .filter(field => field.key.length > 0)
    .slice(0, 50)
}

function normalizeHookTriggers(value: unknown): WorkflowHookTriggerV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map((entry, index): WorkflowHookTriggerV1 => {
      const h = record(entry)
      const phase = WORKFLOW_HOOK_PHASES.includes(h.phase as WorkflowHookPhase)
        ? (h.phase as WorkflowHookPhase)
        : 'PostToolUse'
      const mode = WORKFLOW_HOOK_MODES.includes(h.mode as WorkflowHookMode) ? (h.mode as WorkflowHookMode) : 'observe'
      return {
        id: asTrimmed(h.id) || `hook-${index + 1}`,
        enabled: normalizeBoolean(h.enabled, false),
        workflowId: asTrimmed(h.workflowId),
        phase,
        toolNames: Array.isArray(h.toolNames)
          ? h.toolNames.map(name => asTrimmed(name)).filter(name => name.length > 0).slice(0, 50)
          : [],
        mode,
        timeoutMs: normalizePositiveInteger(h.timeoutMs, 0, 0, 3_600_000),
      }
    })
    .slice(0, 50)
}

function normalizeClassifierCategories(value: unknown): WorkflowClassifierCategoryV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map((entry, index): WorkflowClassifierCategoryV1 => {
      const c = record(entry)
      return { id: asTrimmed(c.id) || `cat-${index + 1}`, label: asTrimmed(c.label) }
    })
    .slice(0, 20)
}

function normalizeEnvVars(value: unknown): WorkflowEnvVarV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map((entry): WorkflowEnvVarV1 => {
      const e = record(entry)
      const type = e.type
      return {
        key: asTrimmed(e.key),
        value: asText(e.value),
        type: type === 'number' || type === 'boolean' || type === 'secret' ? type : 'string',
      }
    })
    .filter(entry => entry.key.length > 0)
    .slice(0, 100)
}

export function normalizeWorkflowNode(value: unknown, index: number): WorkflowNodeV1 | null {
  const n = record(value)
  const type = n.type
  if (typeof type !== 'string' || !WORKFLOW_NODE_KINDS.includes(type as WorkflowNodeKind)) return null
  const kind = type as WorkflowNodeKind
  const nodeInputs = normalizeNodeInputs(n.inputs)
  const base = {
    id: asTrimmed(n.id) || `node-${index + 1}`,
    name: asTrimmed(n.name),
    position: normalizePosition(n.position),
    disabled: normalizeBoolean(n.disabled, false),
    ...normalizeNodeErrorFields(n),
    ...(nodeInputs ? { inputs: nodeInputs } : {}),
  }
  const config = record(n.config)
  switch (kind) {
    case 'manual-trigger': {
      const manualConfig = { workspaceRoot: asTrimmed(config.workspaceRoot) }
      const inputSchema = normalizeWorkflowInputSchema(config.inputSchema)
      return {
        ...base,
        type: 'manual-trigger',
        config: inputSchema.length ? { ...manualConfig, inputSchema } : manualConfig,
      }
    }
    case 'schedule-trigger':
      return {
        ...base,
        type: 'schedule-trigger',
        config: { schedule: normalizeWorkflowSchedule(config.schedule), workspaceRoot: asTrimmed(config.workspaceRoot) },
      }
    case 'webhook-trigger':
      return {
        ...base,
        type: 'webhook-trigger',
        config: {
          path: normalizeWebhookPath(config.path),
          method: normalizeWebhookMethod(config.method),
          workspaceRoot: asTrimmed(config.workspaceRoot),
        },
      }
    case 'ai-agent':
      return {
        ...base,
        type: 'ai-agent',
        config: {
          prompt: asText(config.prompt),
          workspaceRoot: asTrimmed(config.workspaceRoot),
          providerId: asTrimmed(config.providerId),
          model: asTrimmed(config.model),
          reasoningEffort: asTrimmed(config.reasoningEffort, 'medium'),
          mode: asTrimmed(config.mode, 'agent'),
        },
      }
    case 'generate-image':
      return {
        ...base,
        type: 'generate-image',
        config: {
          prompt: asText(config.prompt),
          providerId: asTrimmed(config.providerId),
          model: asTrimmed(config.model),
          size: asTrimmed(config.size),
          outputDir: asTrimmed(config.outputDir, 'images'),
        },
      }
    case 'condition':
      return {
        ...base,
        type: 'condition',
        config: {
          leftExpr: asText(config.leftExpr),
          operator: normalizeConditionOperator(config.operator),
          rightValue: asText(config.rightValue),
          caseSensitive: normalizeBoolean(config.caseSensitive, false),
        },
      }
    case 'switch':
      return {
        ...base,
        type: 'switch',
        config: {
          rules: normalizeSwitchRules(config.rules),
          fallback: normalizeBoolean(config.fallback, true),
        },
      }
    case 'filter':
      return {
        ...base,
        type: 'filter',
        config: {
          leftExpr: asText(config.leftExpr),
          operator: normalizeConditionOperator(config.operator),
          rightValue: asText(config.rightValue),
          caseSensitive: normalizeBoolean(config.caseSensitive, false),
        },
      }
    case 'set-fields':
      return {
        ...base,
        type: 'set-fields',
        config: {
          fields: normalizeFields(config.fields),
          keepIncoming: normalizeBoolean(config.keepIncoming, true),
          scope: config.scope === 'run' ? 'run' : 'payload',
        },
      }
    case 'code':
      return {
        ...base,
        type: 'code',
        config: {
          language:
            config.language === 'python' || config.language === 'bash' ? config.language : 'javascript',
          code: asText(config.code),
        },
      }
    case 'sort':
      return {
        ...base,
        type: 'sort',
        config: {
          field: asTrimmed(config.field),
          order: config.order === 'desc' ? 'desc' : 'asc',
          numeric: normalizeBoolean(config.numeric, false),
        },
      }
    case 'limit':
      return {
        ...base,
        type: 'limit',
        config: {
          count: normalizePositiveInteger(config.count, 10, 1, 10_000),
          from: config.from === 'last' ? 'last' : 'first',
        },
      }
    case 'aggregate':
      return {
        ...base,
        type: 'aggregate',
        config: {
          mode:
            config.mode === 'sum' || config.mode === 'collect' || config.mode === 'join'
              ? config.mode
              : 'count',
          field: asTrimmed(config.field),
          separator: asText(config.separator, ', '),
        },
      }
    case 'http-request':
      return {
        ...base,
        type: 'http-request',
        config: {
          method: normalizeHttpMethod(config.method),
          url: asText(config.url),
          headers: normalizeHttpHeaders(config.headers),
          body: asText(config.body),
          timeoutMs: normalizePositiveInteger(config.timeoutMs, 30_000, 1_000, 600_000),
          parseJson: normalizeBoolean(config.parseJson, true),
        },
      }
    case 'merge':
      return {
        ...base,
        type: 'merge',
        config: { mode: config.mode === 'object' ? 'object' : 'array' },
      }
    case 'subworkflow':
      return {
        ...base,
        type: 'subworkflow',
        config: { workflowId: asTrimmed(config.workflowId) },
      }
    case 'loop':
      return {
        ...base,
        type: 'loop',
        config: {
          workflowId: asTrimmed(config.workflowId),
          mode: config.mode === 'foreach' ? 'foreach' : 'condition',
          arraySource: asText(config.arraySource),
          execution: config.execution === 'parallel' ? 'parallel' : 'sequential',
          concurrency: normalizePositiveInteger(config.concurrency, 4, 1, 8),
          continueOnError: normalizeBoolean(config.continueOnError, false),
          maxIterations: normalizePositiveInteger(config.maxIterations, 10, 1, 100),
          leftExpr: asText(config.leftExpr, 'json.done'),
          operator: normalizeConditionOperator(config.operator),
          rightValue: asText(config.rightValue, 'true'),
          caseSensitive: normalizeBoolean(config.caseSensitive, false),
        },
      }
    case 'delay':
      return {
        ...base,
        type: 'delay',
        config: { delayMs: normalizePositiveInteger(config.delayMs, 1000, 0, 3_600_000) },
      }
    case 'template':
      return {
        ...base,
        type: 'template',
        config: {
          template: asText(config.template),
          outputMode: config.outputMode === 'json' ? 'json' : 'text',
        },
      }
    case 'json':
      return {
        ...base,
        type: 'json',
        config: {
          mode: config.mode === 'stringify' ? 'stringify' : 'parse',
          strict: normalizeBoolean(config.strict, false),
        },
      }
    case 'output':
      return {
        ...base,
        type: 'output',
        config: {
          mode:
            config.mode === 'json' || config.mode === 'passthrough' ? config.mode : 'text',
          textTemplate: asText(config.textTemplate),
          jsonPath: asText(config.jsonPath),
        },
      }
    case 'parameter-extractor':
      return {
        ...base,
        type: 'parameter-extractor',
        config: {
          source: asText(config.source, '{{text}}'),
          instruction: asText(config.instruction),
          fields: normalizeWorkflowInputSchema(config.fields),
          providerId: asTrimmed(config.providerId),
          model: asTrimmed(config.model),
          reasoningEffort: asTrimmed(config.reasoningEffort, 'medium'),
        },
      }
    case 'question-classifier':
      return {
        ...base,
        type: 'question-classifier',
        config: {
          source: asText(config.source, '{{text}}'),
          instruction: asText(config.instruction),
          categories: normalizeClassifierCategories(config.categories),
          providerId: asTrimmed(config.providerId),
          model: asTrimmed(config.model),
          reasoningEffort: asTrimmed(config.reasoningEffort, 'medium'),
        },
      }
    case 'human-approval':
      return {
        ...base,
        type: 'human-approval',
        config: {
          title: asText(config.title, 'Approval required'),
          instruction: asText(config.instruction),
          timeoutMs: normalizePositiveInteger(config.timeoutMs, 0, 0, 3_600_000),
          onTimeout: config.onTimeout === 'rejected' ? 'rejected' : 'approved',
        },
      }
    case 'custom':
      return {
        ...base,
        type: 'custom',
        config: {
          moduleId: asTrimmed(config.moduleId),
          values: record(config.values) as Record<string, string>,
        },
      }
    default:
      return null
  }
}

function normalizeConnections(value: unknown): WorkflowConnectionV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map((entry, index): WorkflowConnectionV1 => {
      const c = record(entry)
      return {
        id: asTrimmed(c.id) || `edge-${index + 1}`,
        source: asTrimmed(c.source),
        sourceHandle: asTrimmed(c.sourceHandle, 'out'),
        target: asTrimmed(c.target),
        targetHandle: asTrimmed(c.targetHandle, 'in'),
      }
    })
    .filter(edge => edge.source && edge.target)
    .slice(0, MAX_WORKFLOW_CONNECTIONS)
}

function normalizeRunStatus(value: unknown): WorkflowRunStatus {
  return value === 'running' || value === 'success' || value === 'error' ? value : 'idle'
}

function normalizeNodeRunStatus(value: unknown): WorkflowNodeRunStatus {
  return value === 'running' || value === 'success' || value === 'error' || value === 'skipped'
    ? value
    : 'pending'
}

function normalizeNodeRunResult(value: unknown): WorkflowNodeRunResultV1 | null {
  const r = record(value)
  const nodeId = asTrimmed(r.nodeId)
  if (!nodeId) return null
  return {
    nodeId,
    status: normalizeNodeRunStatus(r.status),
    startedAt: asText(r.startedAt),
    finishedAt: asText(r.finishedAt),
    message: asText(r.message),
    outputJson: asText(r.outputJson),
    inputJson: asText(r.inputJson) || undefined,
    retries: normalizePositiveInteger(r.retries, 0, 0, 10) || undefined,
    threadId: asText(r.threadId),
    error: asText(r.error),
  }
}

function normalizeRuns(value: unknown): WorkflowRunV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map((entry): WorkflowRunV1 | null => {
      const r = record(entry)
      const id = asTrimmed(r.id)
      if (!id) return null
      const nodeResults = Array.isArray(r.nodeResults)
        ? r.nodeResults.map(normalizeNodeRunResult).filter((x): x is WorkflowNodeRunResultV1 => Boolean(x))
        : []
      return {
        id,
        trigger: asText(r.trigger, 'manual'),
        status: normalizeRunStatus(r.status),
        startedAt: asText(r.startedAt),
        finishedAt: asText(r.finishedAt),
        message: asText(r.message),
        nodeResults,
      }
    })
    .filter((run): run is WorkflowRunV1 => Boolean(run))
    .slice(-MAX_WORKFLOW_RUNS)
}

export function normalizeWorkflow(raw: Partial<WorkflowV1>, index: number, now: string): WorkflowV1 {
  const nodes = migrateTriggerInputExpressions(
    (Array.isArray(raw.nodes) ? raw.nodes : [])
      .map((node, i) => normalizeWorkflowNode(node, i))
      .filter((node): node is WorkflowNodeV1 => Boolean(node))
      .slice(0, 200),
  )
  return {
    id: asTrimmed(raw.id) || `workflow-${index + 1}`,
    name: asTrimmed(raw.name, 'Untitled workflow'),
    enabled: normalizeBoolean(raw.enabled, false),
    callableByAgent: normalizeBoolean(raw.callableByAgent, false),
    env: normalizeEnvVars(raw.env),
    nodes,
    connections: normalizeConnections(raw.connections),
    createdAt: asTrimmed(raw.createdAt, now),
    updatedAt: asTrimmed(raw.updatedAt, now),
    lastRunAt: asText(raw.lastRunAt),
    nextRunAt: asText(raw.nextRunAt),
    lastStatus: normalizeRunStatus(raw.lastStatus),
    lastMessage: asText(raw.lastMessage),
    runs: normalizeRuns(raw.runs),
  }
}

function normalizePresets(value: unknown): WorkflowNodePresetV1[] {
  if (!Array.isArray(value)) return []
  return value
    .map((entry, index): WorkflowNodePresetV1 | null => {
      const p = record(entry)
      const nodeType = p.nodeType
      if (typeof nodeType !== 'string' || !WORKFLOW_NODE_KINDS.includes(nodeType as WorkflowNodeKind)) return null
      const node = normalizeWorkflowNode(
        { type: nodeType, config: p.config, name: p.nodeName },
        index,
      )
      if (!node) return null
      return {
        id: asTrimmed(p.id) || `preset-${index + 1}`,
        label: asTrimmed(p.label, node.name),
        icon: asText(p.icon),
        nodeType: nodeType as WorkflowNodeKind,
        nodeName: asTrimmed(p.nodeName, node.name),
        config: node.config,
      }
    })
    .filter((preset): preset is WorkflowNodePresetV1 => Boolean(preset))
    .slice(0, MAX_WORKFLOW_PRESETS)
}

function normalizeModules(value: unknown): WorkflowCustomModuleV1[] {
  if (!Array.isArray(value)) return []
  const fieldTypes = ['text', 'textarea', 'number', 'boolean', 'select'] as const
  return value
    .map((entry, index): WorkflowCustomModuleV1 => {
      const m = record(entry)
      const fields: WorkflowModuleFieldV1[] = Array.isArray(m.fields)
        ? m.fields
            .map((f): WorkflowModuleFieldV1 => {
              const r = record(f)
              const type = fieldTypes.includes(r.type as (typeof fieldTypes)[number])
                ? (r.type as WorkflowModuleFieldV1['type'])
                : 'text'
              return {
                key: asTrimmed(r.key),
                label: asTrimmed(r.label),
                type,
                defaultValue: asText(r.defaultValue),
                options: Array.isArray(r.options) ? r.options.map(o => asTrimmed(o)).slice(0, 50) : [],
                placeholder: asText(r.placeholder),
              }
            })
            .filter(f => f.key)
        : []
      return {
        id: asTrimmed(m.id) || `module-${index + 1}`,
        name: asTrimmed(m.name, 'Custom module'),
        description: asText(m.description),
        icon: asText(m.icon),
        language:
          m.language === 'python' || m.language === 'bash' ? m.language : 'javascript',
        fields,
        code: asText(m.code),
      }
    })
    .slice(0, 100)
}

export function defaultWorkflowSettings(now: string): WorkflowSettingsV1 {
  return {
    enabled: true,
    defaultWorkspaceRoot: '',
    model: '',
    mode: 'agent',
    keepAwake: false,
    webhookPort: DEFAULT_WEBHOOK_PORT,
    webhookSecret: '',
    presets: [],
    modules: [],
    hookTriggers: [],
  }
}

export function normalizeWorkflowSettings(raw: Partial<WorkflowSettingsV1> | undefined, now: string): WorkflowSettingsV1 {
  const s = record(raw)
  return {
    enabled: normalizeBoolean(s.enabled, true),
    defaultWorkspaceRoot: asTrimmed(s.defaultWorkspaceRoot),
    providerId: asTrimmed(s.providerId) || undefined,
    model: asTrimmed(s.model),
    mode: asTrimmed(s.mode, 'agent'),
    keepAwake: normalizeBoolean(s.keepAwake, false),
    webhookPort: normalizeWorkflowWebhookPort(s.webhookPort, DEFAULT_WEBHOOK_PORT),
    webhookSecret: asText(s.webhookSecret),
    presets: normalizePresets(s.presets),
    modules: normalizeModules(s.modules),
    hookTriggers: normalizeHookTriggers(s.hookTriggers),
  }
}

export function mergeWorkflowSettings(
  current: WorkflowSettingsV1,
  patch: Partial<WorkflowSettingsV1>,
): WorkflowSettingsV1 {
  return {
    ...current,
    ...patch,
    presets: patch.presets ?? current.presets,
    modules: patch.modules ?? current.modules,
    hookTriggers: patch.hookTriggers ?? current.hookTriggers,
  }
}
