"use client";

import * as React from 'react'
import { IconDotsVertical, IconFileDiff, IconExternalLink } from '@tabler/icons-react'
import { cn } from '../../lib/utils'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../../dropdown-menu'

export interface TurnCardActionsMenuProps {
  onOpenDetails?: () => void
  onOpenMultiFileDiff?: () => void
  hasEditOrWriteActivities?: boolean
  className?: string
}

export function TurnCardActionsMenu({
  onOpenDetails,
  onOpenMultiFileDiff,
  hasEditOrWriteActivities,
  className,
}: TurnCardActionsMenuProps) {
  const [isOpen, setIsOpen] = React.useState(false)

  if (!onOpenDetails && !onOpenMultiFileDiff) {
    return null
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <div
          role="button"
          tabIndex={0}
          className={cn(
            "p-1 rounded-[6px] transition-opacity shrink-0",
            "opacity-0 group-hover:opacity-100",
            "bg-background shadow-minimal",
            "text-muted-foreground/50 hover:text-foreground",
            "focus:outline-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:opacity-100",
            isOpen && "opacity-100 text-foreground",
            className
          )}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
            }
          }}
        >
          <IconDotsVertical className="w-3 h-3" />
        </div>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" sideOffset={6}>
        {onOpenMultiFileDiff && hasEditOrWriteActivities && (
          <DropdownMenuItem onSelect={() => onOpenMultiFileDiff()} className="items-start py-2">
            <div className="flex items-center gap-2">
              <IconFileDiff className="w-4 h-4" />
              <span className="text-[13px] leading-tight">查看文件变更</span>
            </div>
          </DropdownMenuItem>
        )}
        {onOpenDetails && (
          <DropdownMenuItem onSelect={() => onOpenDetails()} className="items-start py-2">
            <div className="flex items-center gap-2">
              <IconExternalLink className="w-4 h-4" />
              <span className="text-[13px] leading-tight">查看对话详情</span>
            </div>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
