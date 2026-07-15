/** Minimal 5-field cron matcher (minute hour dom month dow). */
export function parseCronField(field: string, min: number, max: number): Set<number> | null {
  const out = new Set<number>()
  for (const part of field.split(',')) {
    const match = part.trim().match(/^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/)
    if (!match) return null
    const star = match[1] === '*'
    const lo = star ? min : Number(match[1])
    const hi = star ? max : match[2] !== undefined ? Number(match[2]) : match[3] !== undefined ? max : lo
    const step = match[3] !== undefined ? Number(match[3]) : 1
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || step < 1) return null
    for (let value = lo; value <= hi; value += step) {
      if (value >= min && value <= max) out.add(value)
    }
  }
  return out.size ? out : null
}

export function cronNextRun(expr: string, from: Date): Date | null {
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) return null
  const [minPart, hourPart, domPart, monthPart, dowPart] = parts
  if (!minPart || !hourPart || !domPart || !monthPart || !dowPart) return null
  const minutes = parseCronField(minPart, 0, 59)
  const hours = parseCronField(hourPart, 0, 23)
  const doms = parseCronField(domPart, 1, 31)
  const months = parseCronField(monthPart, 1, 12)
  const dowsRaw = parseCronField(dowPart, 0, 7)
  if (!minutes || !hours || !doms || !months || !dowsRaw) return null
  const dows = new Set([...dowsRaw].map(day => (day === 7 ? 0 : day)))
  const domRestricted = domPart.trim() !== '*'
  const dowRestricted = dowPart.trim() !== '*'

  const cursor = new Date(from.getTime())
  cursor.setSeconds(0, 0)
  cursor.setMinutes(cursor.getMinutes() + 1)
  const limit = 366 * 24 * 60
  for (let i = 0; i < limit; i += 1) {
    if (months.has(cursor.getMonth() + 1)) {
      const dom = cursor.getDate()
      const dow = cursor.getDay()
      const dayOk =
        domRestricted && dowRestricted
          ? doms.has(dom) || dows.has(dow)
          : (domRestricted ? doms.has(dom) : true) && (dowRestricted ? dows.has(dow) : true)
      if (dayOk && hours.has(cursor.getHours()) && minutes.has(cursor.getMinutes())) {
        return new Date(cursor.getTime())
      }
    }
    cursor.setMinutes(cursor.getMinutes() + 1)
  }
  return null
}

import type { WorkflowScheduleV1 } from './types.ts'

export function nextRunFromSchedule(schedule: WorkflowScheduleV1, from: Date): string {
  switch (schedule.kind) {
    case 'manual':
      return ''
    case 'at':
      return schedule.atTime.trim()
    case 'interval': {
      const ms = schedule.everyMinutes * 60_000
      return new Date(from.getTime() + ms).toISOString()
    }
    case 'daily': {
      const [h, m] = schedule.timeOfDay.split(':').map(Number)
      const next = new Date(from)
      next.setHours(h || 0, m || 0, 0, 0)
      if (next.getTime() <= from.getTime()) next.setDate(next.getDate() + 1)
      return next.toISOString()
    }
    case 'cron': {
      const next = cronNextRun(schedule.cron, from)
      return next ? next.toISOString() : ''
    }
    default:
      return ''
  }
}

export function workflowHasScheduleTrigger(workflow: { nodes: { type: string; disabled: boolean; config: unknown }[] }): boolean {
  return activeScheduleTriggers(workflow).length > 0
}

type ScheduleTriggerNode = {
  type: 'schedule-trigger'
  disabled: boolean
  config: { schedule: WorkflowScheduleV1 }
}

export function activeScheduleTriggers(
  workflow: { nodes: { type: string; disabled: boolean; config: unknown }[] },
): ScheduleTriggerNode[] {
  return workflow.nodes
    .filter(
      (node): node is ScheduleTriggerNode =>
        node.type === 'schedule-trigger' &&
        !node.disabled &&
        (node.config as { schedule?: { kind?: string } })?.schedule?.kind !== 'manual',
    )
}

/** Earliest next run across all active schedule triggers. */
export function computeWorkflowNextRunAt(
  workflow: { nodes: { type: string; disabled: boolean; config: unknown }[] },
  from: Date,
): string {
  const candidates = activeScheduleTriggers(workflow)
    .map(node => nextRunFromSchedule(node.config.schedule, from))
    .filter(Boolean)
    .map(iso => Date.parse(iso))
    .filter(Number.isFinite)
  if (!candidates.length) return ''
  return new Date(Math.min(...candidates)).toISOString()
}
