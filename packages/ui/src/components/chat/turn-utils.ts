"use client";

/**
 * turn-utils.ts
 *
 * Utilities for grouping messages by turn for TurnCard rendering.
 * Converts the flat Message[] array into grouped turns for email-like display.
 */

import type { ActivityItem, ActivityStatus, ActivityType, ResponseContent, TodoItem } from './TurnCard'

// Re-export ActivityItem for consumers
export type { ActivityItem }

// ============================================================================
// Helpers
// ============================================================================

/**
 * Strip error wrapper tags and prefixes from tool error messages.
 */
function stripErrorTags(content: string | undefined): string | undefined {
  if (!content) return content
  return content
    .replace(/<\/?error>/gi, '')
    .replace(/<\/?tool_use_error>/gi, '')
    .replace(/^\[ERROR]\s*/i, '')
    .trim()
}

function isParentTaskTool(toolName: string | undefined): boolean {
  return toolName === 'Task' || toolName === 'task'
}

// ============================================================================
// Types
// ============================================================================

export interface AssistantTurn {
  type: 'assistant'
  turnId: string
  activities: ActivityItem[]
  response?: ResponseContent
  intent?: string
  isStreaming: boolean
  isComplete: boolean
  timestamp: number
  todos?: TodoItem[]
}

export interface UserTurn {
  type: 'user'
  message: { id: string; content: string; role: string; attachments?: any[]; badges?: any[] }
  timestamp: number
}

export interface SystemTurn {
  type: 'system'
  message: { id: string; content: string; role: string }
  timestamp: number
}

export type Turn = AssistantTurn | UserTurn | SystemTurn

export function getAssistantTurnUiKey(turn: AssistantTurn, index: number): string {
  if (turn.response?.messageId) {
    return `assistant:msg:${turn.response.messageId}`
  }
  return `assistant:turn:${turn.turnId}:${turn.timestamp}:${index}`
}

// ============================================================================
// Turn Lifecycle Phase
// ============================================================================

export type TurnPhase =
  | 'pending'
  | 'tool_active'
  | 'streaming'
  | 'complete'
  | 'interrupted'

export function deriveTurnPhase(turn: AssistantTurn): TurnPhase {
  if (turn.isComplete) return 'complete'
  if (turn.response && turn.response.isStreaming) return 'streaming'
  const hasRunningTools = turn.activities.some(a => a.type === 'tool' && a.status === 'running')
  if (hasRunningTools) return 'tool_active'
  if (turn.activities.length > 0) return 'complete'
  return 'pending'
}

export function shouldShowThinkingIndicator(phase: TurnPhase, isBuffering: boolean): boolean {
  return phase === 'pending' || (phase === 'streaming' && isBuffering)
}

// ============================================================================
// Helper Functions
// ============================================================================

function getToolStatus(message: any): ActivityStatus {
  if (message.errorCode === 'response_too_large') return 'completed'
  if (message.isError) return 'error'
  if (message.toolStatus === 'backgrounded') return 'backgrounded'
  if (message.toolStatus === 'completed') return 'completed'
  if (message.toolResult !== undefined) return 'completed'
  if (message.toolStatus === 'pending') return 'pending'
  return 'running'
}

function messageToActivity(message: any, existingActivities: ActivityItem[] = []): ActivityItem {
  const activity: ActivityItem = {
    id: message.id,
    type: 'tool' as ActivityType,
    status: getToolStatus(message),
    toolName: message.toolName,
    toolUseId: message.toolUseId,
    toolInput: message.toolInput,
    content: message.toolResult || message.content,
    intent: message.toolIntent,
    displayName: message.toolDisplayName,
    timestamp: message.timestamp,
    error: message.isError ? stripErrorTags(message.toolResult || message.content) : undefined,
    parentId: message.parentToolUseId,
    taskId: message.taskId,
    shellId: message.shellId,
    elapsedSeconds: message.elapsedSeconds,
    isBackground: message.isBackground,
  }

  if (activity.parentId) {
    const parent = existingActivities.find(a => a.toolUseId === activity.parentId)
    activity.depth = parent ? (parent.depth || 0) + 1 : 1
  } else {
    activity.depth = 0
  }

  return activity
}

function calculateActivityDepths(activities: ActivityItem[]): void {
  const toolIdToActivity = new Map<string, ActivityItem>()
  for (const activity of activities) {
    if (activity.toolUseId) {
      toolIdToActivity.set(activity.toolUseId, activity)
    }
  }

  for (const activity of activities) {
    let depth = 0
    let parentId = activity.parentId
    while (parentId && depth < 10) {
      depth++
      const parent = toolIdToActivity.get(parentId)
      parentId = parent?.parentId
    }
    activity.depth = depth
  }
}

function extractTodosFromActivities(activities: ActivityItem[]): TodoItem[] | undefined {
  const todoWriteActivities = activities
    .filter(a => a.toolName === 'TodoWrite' && a.status === 'completed' && a.content)
    .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))

  const latestActivity = todoWriteActivities[0]
  if (!latestActivity) return undefined

  try {
    const input = latestActivity.toolInput
    if (input && Array.isArray(input.todos)) {
      return input.todos.map((todo: any) => ({
        content: todo.content,
        status: todo.status as 'pending' | 'in_progress' | 'completed',
        activeForm: todo.activeForm,
      }))
    }
  } catch {
    // ignore
  }

  return undefined
}

// ============================================================================
// Main Grouping Function
// ============================================================================

export interface GroupTurnsOptions {
  isSessionProcessing?: boolean
}

export function groupMessagesByTurn(messages: any[], options: GroupTurnsOptions = {}): Turn[] {
  const visibleMessages = messages.filter((m: any) => !m.hidden)
  const sortedMessages = [...visibleMessages].sort((a, b) => a.timestamp - b.timestamp)

  const turns: Turn[] = []
  let currentTurn: AssistantTurn | null = null

  const flushCurrentTurn = (interrupted = false) => {
    if (currentTurn) {
      currentTurn.activities.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
      calculateActivityDepths(currentTurn.activities)
      currentTurn.todos = extractTodosFromActivities(currentTurn.activities)

      if (interrupted) {
        currentTurn.activities = currentTurn.activities.map(activity =>
          activity.status === 'running'
            ? { ...activity, status: 'error' as ActivityStatus, error: 'Interrupted' }
            : activity
        )
        if (currentTurn.todos) {
          currentTurn.todos = currentTurn.todos.map(todo =>
            todo.status === 'in_progress'
              ? { ...todo, status: 'interrupted' as const }
              : todo
          )
        }
        currentTurn.isStreaming = false
        currentTurn.isComplete = true
      }

      const hasPlan = currentTurn.activities.some(a => a.type === 'plan')
      if (!interrupted && !hasPlan && !currentTurn.response && currentTurn.isComplete && currentTurn.activities.length > 0) {
        const lastTextActivity = [...currentTurn.activities]
          .reverse()
          .find(a => a.type === 'intermediate' && a.content)

        if (lastTextActivity?.content) {
          currentTurn.response = {
            text: lastTextActivity.content,
            isStreaming: false,
            messageId: lastTextActivity.id,
          }
        }
      }

      turns.push(currentTurn)
      currentTurn = null
    }
  }

  for (const message of sortedMessages) {
    if (message.role === 'user') {
      if (currentTurn) currentTurn.isComplete = true
      flushCurrentTurn()
      turns.push({
        type: 'user',
        message,
        timestamp: message.timestamp,
      })
      continue
    }

    if (message.role === 'status') {
      if (!currentTurn) {
        currentTurn = {
          type: 'assistant',
          turnId: message.id,
          activities: [],
          response: undefined,
          intent: undefined,
          isStreaming: true,
          isComplete: false,
          timestamp: message.timestamp,
        }
      }
      currentTurn.activities.push({
        id: message.id,
        type: 'status',
        status: 'running',
        content: message.content,
        timestamp: message.timestamp,
        statusType: message.statusType,
        depth: 0,
      })
      continue
    }

    if (message.role === 'error' || message.role === 'info' || message.role === 'warning') {
      const isInterruption = message.role === 'info'
      if (currentTurn && !isInterruption) currentTurn.isComplete = true
      flushCurrentTurn(isInterruption)
      turns.push({
        type: 'system',
        message,
        timestamp: message.timestamp,
      })
      continue
    }

    if (message.role === 'plan') {
      if (!currentTurn) {
        currentTurn = {
          type: 'assistant',
          turnId: message.turnId || message.id,
          activities: [],
          response: undefined,
          intent: undefined,
          isStreaming: false,
          isComplete: false,
          timestamp: message.timestamp,
        }
      }
      currentTurn.activities.push({
        id: message.id,
        type: 'plan' as ActivityType,
        status: 'completed',
        content: message.content,
        messageId: message.id,
        displayName: 'Plan',
        timestamp: message.timestamp,
      })
      currentTurn.isStreaming = false
      currentTurn.isComplete = true
      flushCurrentTurn()
      continue
    }

    if (message.role === 'tool') {
      const isToolComplete = (message.toolStatus === 'completed' || message.toolResult !== undefined) && message.toolStatus !== 'backgrounded'
      if (!currentTurn) {
        currentTurn = {
          type: 'assistant',
          turnId: message.turnId || message.id,
          activities: [],
          response: undefined,
          intent: message.toolIntent,
          isStreaming: !isToolComplete,
          isComplete: false,
          timestamp: message.timestamp,
        }
      }
      currentTurn.activities.push(messageToActivity(message, currentTurn.activities))
      currentTurn.isStreaming = !isToolComplete
      continue
    }

    if (message.role === 'assistant') {
      if (message.isIntermediate || message.isPending) {
        if (!currentTurn) {
          currentTurn = {
            type: 'assistant',
            turnId: message.turnId || message.id,
            activities: [],
            response: undefined,
            intent: undefined,
            isStreaming: !!message.isPending,
            isComplete: false,
            timestamp: message.timestamp,
          }
        }
        const intermediateActivity: ActivityItem = {
          id: message.id,
          type: 'intermediate',
          status: message.isPending ? 'running' : 'completed',
          content: message.content,
          timestamp: message.timestamp,
          parentId: message.parentToolUseId,
        }
        if (intermediateActivity.parentId) {
          const parent = currentTurn.activities.find(a => a.toolUseId === intermediateActivity.parentId)
          intermediateActivity.depth = parent ? (parent.depth || 0) + 1 : 1
        } else {
          intermediateActivity.depth = 0
        }
        currentTurn.activities.push(intermediateActivity)

        if (!message.isPending && !message.isStreaming) {
          currentTurn.isStreaming = false
        }
        continue
      }

      if (!currentTurn) {
        currentTurn = {
          type: 'assistant',
          turnId: message.turnId || message.id,
          activities: [],
          response: undefined,
          intent: undefined,
          isStreaming: !!message.isStreaming,
          isComplete: !message.isStreaming,
          timestamp: message.timestamp,
        }
      }

      currentTurn.response = {
        text: message.content,
        isStreaming: !!message.isStreaming,
        streamStartTime: message.isStreaming ? message.timestamp : undefined,
        messageId: message.id,
      }
      currentTurn.isStreaming = !!message.isStreaming
      currentTurn.isComplete = !message.isStreaming

      if (!message.isStreaming) {
        flushCurrentTurn()
      }
      continue
    }
  }

  if (options.isSessionProcessing === false && currentTurn && currentTurn.activities.length > 0) {
    currentTurn.isComplete = true
  }

  flushCurrentTurn()

  return turns
}

export function getTurnIntent(turn: AssistantTurn): string | undefined {
  if (turn.intent) return turn.intent
  for (const activity of turn.activities) {
    if (activity.intent) return activity.intent
  }
  return undefined
}

export function hasPendingActivities(turn: AssistantTurn): boolean {
  return turn.activities.some(a => a.status === 'running' || a.status === 'pending' || a.status === 'backgrounded')
}

export function hasErrorActivities(turn: AssistantTurn): boolean {
  return turn.activities.some(a => a.status === 'error')
}

export function getActivitySummary(turn: AssistantTurn): string {
  const completed = turn.activities.filter(a => a.status === 'completed').length
  const running = turn.activities.filter(a => a.status === 'running').length
  const errors = turn.activities.filter(a => a.status === 'error').length

  const parts: string[] = []
  if (running > 0) parts.push(`${running} 运行中`)
  if (completed > 0) parts.push(`${completed} 已完成`)
  if (errors > 0) parts.push(`${errors} 失败`)

  return parts.join(', ') || '无活动'
}

export function formatTurnAsMarkdown(turn: AssistantTurn): string {
  const lines: string[] = []

  if (turn.intent) {
    lines.push(`# ${turn.intent}`)
  } else {
    lines.push('# 对话详情')
  }
  lines.push('')

  const summary = getActivitySummary(turn)
  lines.push(`**状态:** ${turn.isComplete ? '完成' : '进行中'} · ${summary}`)
  lines.push('')

  if (turn.activities.length > 0) {
    lines.push('---')
    lines.push('')
    lines.push('## 活动')
    lines.push('')

    for (const activity of turn.activities) {
      if (activity.type === 'intermediate') {
        lines.push('### 💭 注释')
        lines.push('')
        if (activity.content) {
          lines.push(activity.content)
        }
        lines.push('')
      } else if (activity.toolName) {
        const statusEmoji = activity.status === 'completed' ? '✅' :
                           activity.status === 'error' ? '❌' :
                           activity.status === 'running' ? '⏳' : '⏸️'

        lines.push(`### ${statusEmoji} ${activity.toolName}`)
        lines.push('')

        if (activity.intent) {
          lines.push(`> ${activity.intent}`)
          lines.push('')
        }

        if (activity.toolInput && Object.keys(activity.toolInput).length > 0) {
          lines.push('**输入:**')
          lines.push('```json')
          lines.push(JSON.stringify(activity.toolInput, null, 2))
          lines.push('```')
          lines.push('')
        }

        if (activity.content) {
          lines.push('**结果:**')
          const trimmed = activity.content.trim()
          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
              const parsed = JSON.parse(trimmed)
              lines.push('```json')
              lines.push(JSON.stringify(parsed, null, 2))
              lines.push('```')
            } catch {
              lines.push('```')
              lines.push(activity.content)
              lines.push('```')
            }
          } else {
            lines.push('```')
            lines.push(activity.content)
            lines.push('```')
          }
          lines.push('')
        }

        if (activity.error) {
          lines.push('**错误:**')
          lines.push('```')
          lines.push(activity.error)
          lines.push('```')
          lines.push('')
        }
      }
    }
  }

  if (turn.response?.text) {
    lines.push('---')
    lines.push('')
    lines.push('## 回复')
    lines.push('')
    lines.push(turn.response.text)
  }

  return lines.join('\n')
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '--'
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(1)}s`
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.round(seconds % 60)
  if (minutes >= 2) return `${minutes}m+`
  return `${minutes}m ${remainingSeconds}s`
}

export function formatTokens(count: number): string {
  if (!Number.isFinite(count) || count < 0) return '0'
  count = Math.floor(count)
  if (count < 1000) return count.toString()
  const k = count / 1000
  if (k < 10) return `${k.toFixed(1)}k`
  return `${Math.round(k)}k`
}

// ============================================================================
// Activity Grouping for Task Subagents (simplified)
// ============================================================================

export interface ActivityGroup {
  type: 'group'
  parentId: string
  parentToolName: string
  children: ActivityItem[]
  startTime: number
  endTime: number
  status: ActivityStatus
}

export function isActivityGroup(item: ActivityItem | ActivityGroup): item is ActivityGroup {
  return 'type' in item && item.type === 'group' && 'parentId' in item
}

export function computeLastChildSet(activities: ActivityItem[]): Set<string> {
  const lastByParent = new Map<string | undefined, string>()
  for (const activity of activities) {
    if (activity.depth && activity.depth > 0) {
      lastByParent.set(activity.parentId, activity.id)
    }
  }
  return new Set(lastByParent.values())
}

export function groupActivitiesByParent(activities: ActivityItem[]): (ActivityItem | ActivityGroup)[] {
  const taskToolUseIds = new Set<string>()
  for (const activity of activities) {
    if (isParentTaskTool(activity.toolName ?? '') && activity.toolUseId) {
      taskToolUseIds.add(activity.toolUseId)
    }
  }

  const childrenByParent = new Map<string, ActivityItem[]>()
  for (const activity of activities) {
    if (activity.parentId && taskToolUseIds.has(activity.parentId)) {
      const existing = childrenByParent.get(activity.parentId) || []
      existing.push(activity)
      childrenByParent.set(activity.parentId, existing)
    }
  }

  const childIds = new Set<string>()
  for (const children of childrenByParent.values()) {
    for (const child of children) {
      childIds.add(child.id)
    }
  }

  const result: (ActivityItem | ActivityGroup)[] = []

  for (const activity of activities) {
    if (childIds.has(activity.id)) continue

    if (isParentTaskTool(activity.toolName ?? '')) {
      const children = activity.toolUseId
        ? (childrenByParent.get(activity.toolUseId) || [])
        : []
      result.push({
        type: 'group',
        parentId: activity.id,
        parentToolName: activity.toolName || '',
        children: children.sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0)),
        startTime: activity.timestamp ?? 0,
        endTime: activity.timestamp ?? 0,
        status: activity.status,
      })
    } else {
      result.push(activity)
    }
  }

  return result
}

export function countTotalActivities(items: (ActivityItem | ActivityGroup)[]): number {
  let count = 0
  for (const item of items) {
    if (isActivityGroup(item)) {
      count += 1 + item.children.length
    } else {
      count += 1
    }
  }
  return count
}
