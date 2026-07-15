"use client";

import type { CSSProperties } from 'react'
import { cn } from '../../lib/utils'

export type SystemMessageType = 'error' | 'info' | 'warning' | 'system'

export interface SystemMessageProps {
  content: string
  type: SystemMessageType
  className?: string
}

const MESSAGE_STYLES: Record<SystemMessageType, {
  className: string
  useTintedShadow: boolean
  shadowColor?: string
  bgStyle?: CSSProperties
}> = {
  error: {
    className: 'text-[var(--destructive-text)] shadow-tinted',
    useTintedShadow: true,
    shadowColor: 'var(--destructive-rgb)',
    bgStyle: { backgroundColor: 'oklch(from var(--destructive) l c h / 0.03)' },
  },
  warning: {
    className: 'text-[var(--info-text)] shadow-tinted',
    useTintedShadow: true,
    shadowColor: 'var(--info-rgb)',
    bgStyle: { backgroundColor: 'oklch(from var(--info) l c h / 0.03)' },
  },
  info: {
    className: 'text-muted-foreground border border-muted bg-muted/30',
    useTintedShadow: false,
  },
  system: {
    className: 'text-muted-foreground border border-muted bg-muted/30',
    useTintedShadow: false,
  },
}

export function SystemMessage({ content, type, className }: SystemMessageProps) {
  const style = MESSAGE_STYLES[type]
  return (
    <div className={cn("px-4 py-2", className)}>
      <div
        className={cn("text-sm px-3 py-2 rounded-md", style.className)}
        style={{
          ...style.bgStyle,
          ...(style.useTintedShadow && style.shadowColor
            ? { '--shadow-color': style.shadowColor } as CSSProperties
            : {}),
        }}
      >
        {content}
      </div>
    </div>
  )
}
