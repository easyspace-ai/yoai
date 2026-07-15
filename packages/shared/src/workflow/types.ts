import type { CONDITION_OPERATORS, WORKFLOW_HOOK_MODES, WORKFLOW_HOOK_PHASES } from './constants.ts'

export type WorkflowNodeKind =
  | 'manual-trigger'
  | 'schedule-trigger'
  | 'webhook-trigger'
  | 'ai-agent'
  | 'generate-image'
  | 'condition'
  | 'switch'
  | 'filter'
  | 'set-fields'
  | 'code'
  | 'sort'
  | 'limit'
  | 'aggregate'
  | 'http-request'
  | 'merge'
  | 'subworkflow'
  | 'loop'
  | 'delay'
  | 'template'
  | 'json'
  | 'output'
  | 'parameter-extractor'
  | 'question-classifier'
  | 'human-approval'
  | 'custom'

export type WorkflowRunStatus = 'idle' | 'running' | 'success' | 'error'
export type WorkflowNodeRunStatus = 'pending' | 'running' | 'success' | 'error' | 'skipped'
export type WorkflowTriggerScheduleKind = 'manual' | 'interval' | 'daily' | 'at' | 'cron'
export type WorkflowConditionOperator = (typeof CONDITION_OPERATORS)[number]
export type WorkflowHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type WorkflowWebhookMethod = WorkflowHttpMethod | 'ANY'
export type WorkflowCodeLanguage = 'javascript' | 'python' | 'bash'
export type WorkflowNodeInputType = 'text' | 'number' | 'boolean' | 'json'
export type WorkflowNodeErrorMode = 'fail' | 'continue' | 'fallback'
export type WorkflowLoopMode = 'condition' | 'foreach'
export type WorkflowLoopExecution = 'sequential' | 'parallel'
export type WorkflowApprovalDecision = 'approved' | 'rejected'
export type WorkflowHookPhase = (typeof WORKFLOW_HOOK_PHASES)[number]
export type WorkflowHookMode = (typeof WORKFLOW_HOOK_MODES)[number]

export type WorkflowPayload = { json: unknown; text: string }

export type WorkflowScheduleV1 = {
  kind: WorkflowTriggerScheduleKind
  everyMinutes: number
  timeOfDay: string
  atTime: string
  cron: string
}

export type WorkflowInputFieldV1 = {
  key: string
  label: string
  type: 'text' | 'paragraph' | 'number' | 'boolean' | 'select' | 'json'
  required: boolean
  options: string[]
  defaultValue: string
  description: string
}

export type WorkflowNodeInputV1 = {
  key: string
  type: WorkflowNodeInputType
  source: string
}

export type WorkflowManualTriggerConfigV1 = {
  workspaceRoot: string
  inputSchema?: WorkflowInputFieldV1[]
}

export type WorkflowScheduleTriggerConfigV1 = {
  schedule: WorkflowScheduleV1
  workspaceRoot: string
}

export type WorkflowWebhookTriggerConfigV1 = {
  path: string
  method: WorkflowWebhookMethod
  workspaceRoot: string
}

export type WorkflowAiAgentConfigV1 = {
  prompt: string
  workspaceRoot: string
  providerId: string
  model: string
  reasoningEffort: string
  mode: string
}

export type WorkflowGenerateImageConfigV1 = {
  prompt: string
  providerId: string
  model: string
  size: string
  outputDir: string
}

export type WorkflowConditionConfigV1 = {
  leftExpr: string
  operator: WorkflowConditionOperator
  rightValue: string
  caseSensitive: boolean
}

export type WorkflowSwitchRuleV1 = WorkflowConditionConfigV1

export type WorkflowSwitchConfigV1 = {
  rules: WorkflowSwitchRuleV1[]
  fallback: boolean
}

export type WorkflowFilterConfigV1 = WorkflowConditionConfigV1

export type WorkflowFieldV1 = { key: string; value: string }

export type WorkflowSetFieldsConfigV1 = {
  fields: WorkflowFieldV1[]
  keepIncoming: boolean
  scope?: 'payload' | 'run'
}

export type WorkflowCodeConfigV1 = {
  language: WorkflowCodeLanguage
  code: string
}

export type WorkflowSortConfigV1 = {
  field: string
  order: 'asc' | 'desc'
  numeric: boolean
}

export type WorkflowLimitConfigV1 = {
  count: number
  from: 'first' | 'last'
}

export type WorkflowAggregateConfigV1 = {
  mode: 'count' | 'sum' | 'collect' | 'join'
  field: string
  separator: string
}

export type WorkflowHttpHeaderV1 = { key: string; value: string }

export type WorkflowHttpRequestConfigV1 = {
  method: WorkflowHttpMethod
  url: string
  headers: WorkflowHttpHeaderV1[]
  body: string
  timeoutMs: number
  parseJson: boolean
}

export type WorkflowMergeConfigV1 = {
  mode: 'array' | 'object'
}

export type WorkflowSubWorkflowConfigV1 = {
  workflowId: string
}

export type WorkflowLoopConfigV1 = {
  workflowId: string
  mode?: WorkflowLoopMode
  arraySource?: string
  execution?: WorkflowLoopExecution
  concurrency?: number
  continueOnError?: boolean
  maxIterations: number
  leftExpr: string
  operator: WorkflowConditionOperator
  rightValue: string
  caseSensitive: boolean
}

export type WorkflowDelayConfigV1 = { delayMs: number }

export type WorkflowTemplateConfigV1 = {
  template: string
  outputMode: 'text' | 'json'
}

export type WorkflowJsonConfigV1 = {
  mode: 'parse' | 'stringify'
  strict: boolean
}

export type WorkflowOutputConfigV1 = {
  mode: 'text' | 'json' | 'passthrough'
  textTemplate: string
  jsonPath: string
}

export type WorkflowParameterExtractorConfigV1 = {
  source: string
  instruction: string
  fields: WorkflowInputFieldV1[]
  providerId: string
  model: string
  reasoningEffort: string
}

export type WorkflowClassifierCategoryV1 = { id: string; label: string }

export type WorkflowQuestionClassifierConfigV1 = {
  source: string
  instruction: string
  categories: WorkflowClassifierCategoryV1[]
  providerId: string
  model: string
  reasoningEffort: string
}

export type WorkflowHumanApprovalConfigV1 = {
  title: string
  instruction: string
  timeoutMs: number
  onTimeout: WorkflowApprovalDecision
}

export type WorkflowCustomConfigV1 = {
  moduleId: string
  values: Record<string, string>
}

export type WorkflowNodeConfigByKind = {
  'manual-trigger': WorkflowManualTriggerConfigV1
  'schedule-trigger': WorkflowScheduleTriggerConfigV1
  'webhook-trigger': WorkflowWebhookTriggerConfigV1
  'ai-agent': WorkflowAiAgentConfigV1
  'generate-image': WorkflowGenerateImageConfigV1
  condition: WorkflowConditionConfigV1
  switch: WorkflowSwitchConfigV1
  filter: WorkflowFilterConfigV1
  'set-fields': WorkflowSetFieldsConfigV1
  code: WorkflowCodeConfigV1
  sort: WorkflowSortConfigV1
  limit: WorkflowLimitConfigV1
  aggregate: WorkflowAggregateConfigV1
  'http-request': WorkflowHttpRequestConfigV1
  merge: WorkflowMergeConfigV1
  subworkflow: WorkflowSubWorkflowConfigV1
  loop: WorkflowLoopConfigV1
  delay: WorkflowDelayConfigV1
  template: WorkflowTemplateConfigV1
  json: WorkflowJsonConfigV1
  output: WorkflowOutputConfigV1
  'parameter-extractor': WorkflowParameterExtractorConfigV1
  'question-classifier': WorkflowQuestionClassifierConfigV1
  'human-approval': WorkflowHumanApprovalConfigV1
  custom: WorkflowCustomConfigV1
}

export type WorkflowNodeV1 = {
  [K in WorkflowNodeKind]: {
    id: string
    type: K
    name: string
    position: { x: number; y: number }
    disabled: boolean
    onError?: WorkflowNodeErrorMode
    retries?: number
    retryDelayMs?: number
    fallbackJson?: string
    inputs?: WorkflowNodeInputV1[]
    config: WorkflowNodeConfigByKind[K]
  }
}[WorkflowNodeKind]

export type WorkflowConnectionV1 = {
  id: string
  source: string
  sourceHandle: string
  target: string
  targetHandle: string
}

export type WorkflowEnvVarV1 = {
  key: string
  value: string
  type: 'string' | 'number' | 'boolean' | 'secret'
}

export type WorkflowNodeRunResultV1 = {
  nodeId: string
  status: WorkflowNodeRunStatus
  startedAt: string
  finishedAt: string
  message: string
  outputJson: string
  inputJson?: string
  retries?: number
  threadId: string
  error: string
}

export type WorkflowRunV1 = {
  id: string
  trigger: string
  status: WorkflowRunStatus
  startedAt: string
  finishedAt: string
  message: string
  nodeResults: WorkflowNodeRunResultV1[]
}

export type WorkflowV1 = {
  id: string
  name: string
  enabled: boolean
  callableByAgent: boolean
  env: WorkflowEnvVarV1[]
  nodes: WorkflowNodeV1[]
  connections: WorkflowConnectionV1[]
  createdAt: string
  updatedAt: string
  lastRunAt: string
  nextRunAt: string
  lastStatus: WorkflowRunStatus
  lastMessage: string
  runs: WorkflowRunV1[]
}

export type WorkflowHookTriggerV1 = {
  id: string
  enabled: boolean
  workflowId: string
  phase: WorkflowHookPhase
  toolNames: string[]
  mode: WorkflowHookMode
  timeoutMs: number
}

export type WorkflowSettingsV1 = {
  enabled: boolean
  defaultWorkspaceRoot: string
  providerId?: string
  model: string
  mode: string
  keepAwake: boolean
  webhookPort: number
  webhookSecret: string
  presets: WorkflowNodePresetV1[]
  modules: WorkflowCustomModuleV1[]
  hookTriggers: WorkflowHookTriggerV1[]
}

export type WorkflowNodePresetV1 = {
  id: string
  label: string
  icon: string
  nodeType: WorkflowNodeKind
  nodeName: string
  config: WorkflowNodeV1['config']
}

export type WorkflowModuleFieldV1 = {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'boolean' | 'select'
  defaultValue: string
  options: string[]
  placeholder: string
}

export type WorkflowCustomModuleV1 = {
  id: string
  name: string
  description: string
  icon: string
  language: WorkflowCodeLanguage
  fields: WorkflowModuleFieldV1[]
  code: string
}

export type WorkflowPendingApprovalV1 = {
  token: string
  workflowId: string
  runId: string
  nodeId: string
  nodeName: string
  title: string
  instruction: string
  createdAt: string
}

export type WorkflowRuntimeStatus = {
  runningWorkflowIds: string[]
  nodeStatus: Record<string, Record<string, WorkflowNodeRunStatus>>
  nodeResults: Record<string, Record<string, WorkflowNodeRunResultV1>>
  pendingApprovals: WorkflowPendingApprovalV1[]
}

export type WorkflowRunResult =
  | { ok: true; runId: string; status: WorkflowRunStatus; message: string }
  | { ok: false; message: string }

export type WorkflowNodeTestResult =
  | { ok: true; result: WorkflowNodeRunResultV1 }
  | { ok: false; message: string }

export type InterpScope = {
  nodes?: Record<string, WorkflowPayload>
  env?: Record<string, unknown>
  run?: Record<string, unknown>
  input?: Record<string, unknown>
  loop?: { index: number; item: unknown; total: number }
}

export type NodeOutcome = {
  payload: WorkflowPayload
  message: string
  branch?: string
  threadId?: string
  pauseApproval?: WorkflowPendingApprovalV1
}

export type WorkflowDslV1 = {
  dsv: 1
  kind: 'workflow'
  app: string
  exportedAt: string
  workflow: WorkflowV1
}

export type WorkflowImportResult =
  | { ok: true; workflow: WorkflowV1 }
  | { ok: false; error: 'invalid-json' | 'unsupported' | 'empty' }
