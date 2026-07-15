import type { WorkflowNodeKind } from './types.ts'

export const MAX_WORKFLOW_RUNS = 20
export const MAX_WORKFLOW_CONNECTIONS = 512
export const MAX_WORKFLOW_NODES = 200
export const MAX_WORKFLOW_HTTP_HEADERS = 50
export const MAX_WORKFLOW_PRESETS = 100
export const MAX_SUBWORKFLOW_DEPTH = 5
export const MAX_NODE_EXECUTIONS = 200
export const MAX_RUN_DURATION_MS = 30 * 60_000
export const HTTP_MAX_RESPONSE_BYTES = 5_000_000
export const DEFAULT_WEBHOOK_PORT = 18799
export const PREVIOUS_WEBHOOK_PORT = 8799
export const AI_NODE_RESPONSE_TIMEOUT_MS = 30 * 60_000
export const NO_BRANCH = '__none__'

export const WORKFLOW_NODE_KINDS: readonly WorkflowNodeKind[] = [
  'manual-trigger',
  'schedule-trigger',
  'webhook-trigger',
  'ai-agent',
  'generate-image',
  'condition',
  'switch',
  'filter',
  'set-fields',
  'code',
  'sort',
  'limit',
  'aggregate',
  'http-request',
  'merge',
  'subworkflow',
  'loop',
  'delay',
  'template',
  'json',
  'output',
  'parameter-extractor',
  'question-classifier',
  'human-approval',
  'custom',
] as const

export const WORKFLOW_PALETTE_GROUPS = {
  trigger: ['manual-trigger', 'schedule-trigger', 'webhook-trigger'] as WorkflowNodeKind[],
  ai: ['ai-agent', 'generate-image', 'parameter-extractor', 'question-classifier'] as WorkflowNodeKind[],
  flow: ['condition', 'switch', 'question-classifier', 'filter', 'merge', 'loop', 'human-approval'] as WorkflowNodeKind[],
  data: ['set-fields', 'template', 'json', 'code', 'sort', 'limit', 'aggregate'] as WorkflowNodeKind[],
  action: ['http-request', 'subworkflow', 'delay', 'output', 'custom'] as WorkflowNodeKind[],
} as const

export const WORKFLOW_HOOK_PHASES = [
  'PreToolUse',
  'PostToolUse',
  'UserPromptSubmit',
  'TurnStart',
  'TurnEnd',
  'PreCompact',
] as const

export const WORKFLOW_HOOK_MODES = ['observe', 'block', 'rewrite'] as const

export const WORKFLOW_INPUT_FIELD_TYPES = ['text', 'paragraph', 'number', 'boolean', 'select', 'json'] as const
export const WORKFLOW_NODE_INPUT_TYPES = ['text', 'number', 'boolean', 'json'] as const

export const CONDITION_OPERATORS = [
  'contains',
  'notContains',
  'equals',
  'notEquals',
  'startsWith',
  'endsWith',
  'isEmpty',
  'isNotEmpty',
  'gt',
  'gte',
  'lt',
  'lte',
] as const
