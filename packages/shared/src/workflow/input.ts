import { DEFAULT_WEBHOOK_PORT } from './constants.ts'
import { safeJson } from './expression.ts'
import type { WorkflowInputFieldV1, WorkflowPayload, WorkflowSettingsV1 } from './types.ts'

function coerceInputFieldValue(field: WorkflowInputFieldV1, raw: unknown): unknown {
  const asString = typeof raw === 'string' ? raw : raw === undefined || raw === null ? '' : String(raw)
  switch (field.type) {
    case 'number':
      return typeof raw === 'number' ? raw : asString.trim() === '' ? 0 : Number(asString) || 0
    case 'boolean':
      return typeof raw === 'boolean' ? raw : asString === 'true' || asString === '1'
    case 'json':
      if (raw && typeof raw === 'object') return raw
      try {
        return JSON.parse(asString)
      } catch {
        return asString
      }
    default:
      return raw && typeof raw === 'object' ? raw : asString
  }
}

/** Build the run's initial payload from the manual trigger's input schema (or pass input through verbatim). */
export function coerceInputToPayload(schema: WorkflowInputFieldV1[] | undefined, input: unknown): WorkflowPayload {
  if (!schema || schema.length === 0) {
    if (input === undefined || input === null) return { json: {}, text: '' }
    if (typeof input === 'string') return { json: { text: input }, text: input }
    return { json: input, text: safeJson(input) }
  }
  let src: Record<string, unknown> = {}
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    src = input as Record<string, unknown>
  } else if (typeof input === 'string' && input.trim()) {
    try {
      const parsed = JSON.parse(input)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) src = parsed as Record<string, unknown>
    } catch {
      /* not a JSON object — fields fall back to defaults */
    }
  }
  const json: Record<string, unknown> = {}
  for (const field of schema) {
    json[field.key] = coerceInputFieldValue(field, field.key in src ? src[field.key] : field.defaultValue)
  }
  return { json, text: safeJson(json) }
}

/** Default manual-trigger input object for a run (schema defaults applied). */
export function buildRunInputJson(schema: WorkflowInputFieldV1[] | undefined): string {
  if (!schema?.length) return '{}'
  const json: Record<string, unknown> = {}
  for (const field of schema) {
    json[field.key] = coerceInputFieldValue(field, field.defaultValue)
  }
  return JSON.stringify(json)
}

/** Returns the first required input key missing from `input`, or null if all present. */
export function missingRequiredInput(schema: WorkflowInputFieldV1[] | undefined, input: unknown): string | null {
  if (!schema) return null
  const src = input && typeof input === 'object' && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
  for (const field of schema) {
    if (field.required && !(field.key in src) && !field.defaultValue.trim()) return field.label || field.key
  }
  return null
}

export function buildWorkflowRunCurl(settings: Pick<WorkflowSettingsV1, 'webhookPort' | 'webhookSecret'>, name: string): string {
  const port = settings.webhookPort || DEFAULT_WEBHOOK_PORT
  const secret = settings.webhookSecret.trim()
  const lines = [
    `curl -X POST http://127.0.0.1:${port}/workflow/run \\`,
    `  -H "Content-Type: application/json" \\`,
  ]
  if (secret) lines.push(`  -H "x-craft-secret: ${secret}" \\`)
  const payload = JSON.stringify({ workflow: name, input: {} }).replace(/'/g, "'\\''")
  lines.push(`  -d '${payload}'`)
  return lines.join('\n')
}
