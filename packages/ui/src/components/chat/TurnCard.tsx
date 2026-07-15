"use client";

import { useMemo, useState, useCallback } from 'react'
import {
  IconChevronRight,
  IconCircleCheck,
  IconCircleX,
  IconCircle,
  IconMessageCircle,
  IconArrowUpRight,
  IconPencil,
  IconFilePencil,
  IconLoader2,
} from '@tabler/icons-react'
import { cn } from '../../lib/utils'
import { ResponseCard } from './ResponseCard'
import { TurnCardActionsMenu } from './TurnCardActionsMenu'
import { computeLastChildSet, formatDuration, formatTokens, deriveTurnPhase, shouldShowThinkingIndicator } from './turn-utils'

// ============================================================================
// Utilities
// ============================================================================

function stripMarkdown(text: string): string {
  return text
    .replace(/```(?:\w+)?\n?([\s\S]*?)```/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/^>\s+/gm, '')
    .replace(/^---+$/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// ============================================================================
// Size Configuration
// ============================================================================

export const SIZE_CONFIG = {
  fontSize: 'text-[13px]',
  iconSize: 'w-3 h-3',
  spinnerSize: 'text-[10px]',
  spinnerSizeSmall: 'text-[8px]',
  activityRowHeight: 24,
  maxVisibleActivities: 15,
  staggeredAnimationLimit: 10,
} as const

// ============================================================================
// Types
// ============================================================================

export type ActivityStatus = 'pending' | 'running' | 'completed' | 'error' | 'backgrounded'
export type ActivityType = 'tool' | 'thinking' | 'intermediate' | 'status' | 'plan'

export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'interrupted'

export interface TodoItem {
  content: string
  status: TodoStatus
  activeForm?: string
}

export interface ActivityItem {
  id: string
  type: ActivityType
  status: ActivityStatus
  toolName?: string
  toolUseId?: string
  toolInput?: Record<string, unknown>
  content?: string
  intent?: string
  messageId?: string
  displayName?: string
  timestamp?: number
  error?: string
  parentId?: string
  depth?: number
  statusType?: string
  taskId?: string
  shellId?: string
  elapsedSeconds?: number
  isBackground?: boolean
}

export interface ResponseContent {
  text: string
  isStreaming: boolean
  streamStartTime?: number
  isPlan?: boolean
  messageId?: string
}

// ============================================================================
// ActivityStatusIcon
// ============================================================================

export function ActivityStatusIcon({
  status,
  toolName,
}: {
  status: ActivityStatus
  toolName?: string
}) {
  const renderIcon = () => {
    switch (status) {
      case 'pending':
        return <IconCircle className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-muted-foreground/50")} />
      case 'running':
        return (
          <div className={cn(SIZE_CONFIG.iconSize, "flex items-center justify-center shrink-0")}>
            <IconLoader2 className={cn(SIZE_CONFIG.spinnerSize, "animate-spin shrink-0")} />
          </div>
        )
      case 'backgrounded':
        return (
          <div className={cn(SIZE_CONFIG.iconSize, "flex items-center justify-center shrink-0")}>
            <IconLoader2 className={cn(SIZE_CONFIG.spinnerSize, "text-accent animate-spin shrink-0")} />
          </div>
        )
      case 'completed':
        if (toolName === 'Edit') {
          return <IconPencil className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-accent")} />
        }
        if (toolName === 'Write') {
          return <IconFilePencil className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-accent")} />
        }
        return <IconCircleCheck className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-success")} />
      case 'error':
        return <IconCircleX className={cn(SIZE_CONFIG.iconSize, "shrink-0 text-destructive")} />
    }
  }

  return (
    <span className="shrink-0">
      {renderIcon()}
    </span>
  )
}

// ============================================================================
// TreeViewConnector
// ============================================================================

function TreeViewConnector({ depth }: { depth: number; isLastChild?: boolean }) {
  if (depth === 0) return null
  return (
    <div className="flex self-stretch">
      {Array.from({ length: depth }).map((_, i) => (
        <div key={i} className="w-4 shrink-0" />
      ))}
    </div>
  )
}

// ============================================================================
// ActivityRow
// ============================================================================

interface ActivityRowProps {
  activity: ActivityItem
  onOpenDetails?: () => void
  isLastChild?: boolean
}

function ActivityRow({ activity, onOpenDetails, isLastChild }: ActivityRowProps) {
  const depth = activity.depth || 0

  if (activity.type === 'intermediate') {
    const isThinking = activity.status === 'running'
    const displayContent = isThinking ? '思考中...' : stripMarkdown(activity.content || '')
    const isComplete = activity.status === 'completed'
    return (
      <div className="flex items-stretch">
        <TreeViewConnector depth={depth} isLastChild={isLastChild} />
        <div
          className={cn(
            "group/row flex items-center gap-2 py-0.5 text-foreground/75 flex-1 min-w-0",
            SIZE_CONFIG.fontSize
          )}
        >
          {isThinking ? (
            <div className={cn(SIZE_CONFIG.iconSize, "flex items-center justify-center shrink-0")}>
              <IconLoader2 className={cn(SIZE_CONFIG.spinnerSize, "animate-spin shrink-0")} />
            </div>
          ) : (
            <IconMessageCircle className={cn(SIZE_CONFIG.iconSize, "shrink-0")} />
          )}
          <span className="truncate flex-1">{displayContent}</span>
          {onOpenDetails && isComplete && (
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => { e.stopPropagation(); onOpenDetails() }}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); onOpenDetails() } }}
              className={cn(
                "p-0.5 rounded-[3px] opacity-0 group-hover/row:opacity-100 transition-opacity shrink-0",
                "hover:bg-muted/80 focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              )}
            >
              <IconArrowUpRight className={SIZE_CONFIG.iconSize} />
            </div>
          )}
        </div>
      </div>
    )
  }

  if (activity.type === 'status') {
    const isRunning = activity.status === 'running'
    return (
      <div className="flex items-stretch">
        <TreeViewConnector depth={depth} isLastChild={isLastChild} />
        <div
          className={cn(
            "flex items-center gap-2 py-0.5 text-muted-foreground flex-1 min-w-0",
            SIZE_CONFIG.fontSize
          )}
        >
          <div className={cn(SIZE_CONFIG.iconSize, "flex items-center justify-center shrink-0")}>
            {isRunning ? (
              <IconLoader2 className={cn(SIZE_CONFIG.spinnerSizeSmall, "animate-spin shrink-0")} />
            ) : (
              <IconCircleCheck className={cn(SIZE_CONFIG.iconSize, "text-success")} />
            )}
          </div>
          <span className="truncate">{activity.content}</span>
        </div>
      </div>
    )
  }

  const displayName = activity.displayName || activity.toolName || '处理中'
  const isComplete = activity.status === 'completed' || activity.status === 'error'
  const isBackgrounded = activity.status === 'backgrounded'

  return (
    <div className="flex items-stretch">
      <TreeViewConnector depth={depth} isLastChild={isLastChild} />
      <div
        className={cn(
          "group/row flex items-center gap-2 py-0.5 text-muted-foreground flex-1 min-w-0",
          SIZE_CONFIG.fontSize
        )}
      >
        <ActivityStatusIcon status={activity.status} toolName={activity.toolName} />
        <span className={cn("shrink-0", onOpenDetails && isComplete && "group-hover/row:underline")}>
          {displayName}
        </span>

        {/* Intent/description */}
        {(activity.intent || (activity.toolInput && 'description' in activity.toolInput)) && (
          <span className="truncate flex-1 min-w-0">
            <span className="opacity-60"> · </span>
            <span className="opacity-70">{activity.intent || String((activity.toolInput as Record<string, string> | undefined)?.description ?? '')}</span>
          </span>
        )}

        {/* Background info */}
        {isBackgrounded && (
          <span className="text-accent truncate min-w-0 max-w-[300px]">
            {activity.taskId ? `Task: ${activity.taskId}` : activity.shellId ? `Shell: ${activity.shellId}` : ''}
            {activity.elapsedSeconds ? `, ${formatDuration(activity.elapsedSeconds * 1000)}` : ''}
          </span>
        )}

        {/* Error badge */}
        {activity.status === 'error' && activity.error && (
          <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] text-destructive font-medium cursor-default shrink-0 bg-destructive/5">
            错误
          </span>
        )}

        {onOpenDetails && isComplete && (
          <div
            role="button"
            tabIndex={0}
            onClick={(e) => { e.stopPropagation(); onOpenDetails() }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); onOpenDetails() } }}
            className={cn(
              "p-0.5 rounded-[3px] opacity-0 group-hover/row:opacity-100 transition-opacity shrink-0",
              "hover:bg-muted/80 focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            )}
          >
            <IconArrowUpRight className={SIZE_CONFIG.iconSize} />
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================================
// TurnCard Props
// ============================================================================

export interface TurnCardProps {
  turnId: string
  activities: ActivityItem[]
  response?: ResponseContent
  intent?: string
  isStreaming: boolean
  isComplete: boolean
  defaultExpanded?: boolean
  isExpanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
  onOpenFile?: (path: string) => void
  onOpenUrl?: (url: string) => void
  onPopOut?: (text: string) => void
  onOpenDetails?: () => void
  onAcceptPlan?: () => void
  onAcceptPlanWithCompact?: () => void
  isLastResponse?: boolean
  todos?: TodoItem[]
  usage?: { inputTokens: number; outputTokens: number }
}

// ============================================================================
// TurnCard Component
// ============================================================================

export function TurnCard({
  turnId,
  activities,
  response,
  intent,
  isStreaming,
  isComplete,
  defaultExpanded = true,
  isExpanded: controlledExpanded,
  onExpandedChange,
  onOpenFile,
  onOpenUrl,
  onPopOut,
  onOpenDetails,
  onAcceptPlan,
  onAcceptPlanWithCompact,
  isLastResponse,
  todos,
  usage,
}: TurnCardProps) {
  const [localExpanded, setLocalExpanded] = useState(defaultExpanded)
  const isExpanded = controlledExpanded !== undefined ? controlledExpanded : localExpanded

  const toggleExpanded = useCallback(() => {
    const next = !isExpanded
    if (controlledExpanded === undefined) {
      setLocalExpanded(next)
    }
    onExpandedChange?.(next)
  }, [isExpanded, controlledExpanded, onExpandedChange])

  const phase = useMemo(() => deriveTurnPhase({
    type: 'assistant' as const,
    turnId,
    activities,
    response,
    intent,
    isStreaming,
    isComplete,
    timestamp: activities[0]?.timestamp || Date.now(),
  }), [turnId, activities, response, intent, isStreaming, isComplete])

  const isBuffering = response?.isStreaming && !(response.text.length > 0)
  const showThinking = shouldShowThinkingIndicator(phase, isBuffering ?? false)

  const isPlan = response?.isPlan
  const hasActivities = activities.length > 0

  // Collapsed preview text
  const previewText = useMemo(() => {
    if (intent) return intent
    const activityWithIntent = activities.find(a => a.intent)
    if (activityWithIntent?.intent) return activityWithIntent.intent

    if (isStreaming && response) return '回复中...'
    if (isStreaming) {
      const latestIntermediate = [...activities].reverse().find(a => a.type === 'intermediate' && a.content)
      if (latestIntermediate?.content) return latestIntermediate.content
    }
    const runningTools = activities.filter(a => a.status === 'running' && a.toolName)
    if (runningTools.length > 0) {
      return `${runningTools.map(a => a.toolName).slice(0, 3).join(', ')}...`
    }
    if (isComplete || activities.length > 0) {
      const errorCount = activities.filter(a => a.status === 'error').length
      return errorCount > 0
        ? `已完成 (${errorCount} 个错误)`
        : '已完成'
    }
    return '准备中...'
  }, [intent, activities, isStreaming, response])

  // Activity count badge
  const activityCount = activities.length

  // Error count
  const errorCount = activities.filter(a => a.status === 'error').length

  return (
    <div className="group">
      {/* Collapsed state header */}
      <div
        className={cn(
          "flex items-center gap-2 py-1.5 px-2 rounded-md cursor-pointer select-none",
          "hover:bg-muted/50 transition-colors",
          SIZE_CONFIG.fontSize
        )}
        onClick={toggleExpanded}
      >
        <IconChevronRight
          className={cn(
            "w-3 h-3 text-muted-foreground/50 transition-transform shrink-0",
            isExpanded && "rotate-90"
          )}
        />
        <span className="truncate text-foreground/80">{previewText}</span>
        {!isComplete && isStreaming && (
          <IconLoader2 className="h-3 w-3 animate-spin text-accent shrink-0" />
        )}
        {errorCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] text-destructive font-medium bg-destructive/5 shrink-0">
            {errorCount} 错误
          </span>
        )}
        {activityCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-[4px] text-[10px] text-muted-foreground bg-muted/50 shrink-0">
            {activityCount}
          </span>
        )}
        <div className="flex-1" />
        <TurnCardActionsMenu
          onOpenDetails={onOpenDetails}
          hasEditOrWriteActivities={false}
        />
      </div>

      {/* Expanded content */}
      {isExpanded && (
        <div className="pl-6 space-y-2">
          {/* Activity list */}
          {hasActivities && (
            <div className="space-y-0.5">
              {activities.map((activity, idx) => (
                <ActivityRow
                  key={activity.id}
                  activity={activity}
                  onOpenDetails={onOpenDetails}
                  isLastChild={idx === activities.length - 1}
                />
              ))}
            </div>
          )}

          {/* Status indicator */}
          {showThinking && (
            <div className="flex items-center gap-2 text-muted-foreground py-2">
              <IconLoader2 className="h-3.5 w-3.5 animate-spin" />
              <span className="text-sm">思考中...</span>
            </div>
          )}

          {/* Response card */}
          {response && (
            <ResponseCard
              text={response.text}
              isStreaming={response.isStreaming}
              streamStartTime={response.streamStartTime}
              variant={isPlan ? 'plan' : 'response'}
              messageId={response.messageId}
              onAccept={onAcceptPlan}
              onAcceptWithCompact={onAcceptPlanWithCompact}
              isLastResponse={isLastResponse}
              showAcceptPlan={isPlan}
              onPopOut={onPopOut ? (text) => onPopOut(text) : undefined}
            />
          )}

          {/* Todos */}
          {todos && todos.length > 0 && (
            <div className="space-y-1 py-1">
              {todos.map((todo, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm">
                  <span className={cn(
                    "w-2 h-2 rounded-full shrink-0",
                    todo.status === 'completed' && "bg-success",
                    todo.status === 'in_progress' && "bg-accent animate-pulse",
                    todo.status === 'pending' && "bg-muted-foreground/30",
                    todo.status === 'interrupted' && "bg-destructive",
                  )} />
                  <span className={cn(
                    "truncate",
                    todo.status === 'completed' && "text-muted-foreground line-through",
                    todo.status === 'in_progress' && "text-foreground",
                    todo.status === 'pending' && "text-muted-foreground/70",
                    todo.status === 'interrupted' && "text-destructive",
                  )}>
                    {todo.status === 'in_progress' && todo.activeForm ? todo.activeForm : todo.content}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Token usage */}
          {usage && isComplete && (
            <div className="flex items-center gap-2 text-[11px] text-muted-foreground/60 pt-1 pb-2">
              <span>输入: {formatTokens(usage.inputTokens)}</span>
              <span>·</span>
              <span>输出: {formatTokens(usage.outputTokens)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
