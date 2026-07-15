"use client";

import { cn } from "@workbench/ui/utils";
import { MarkdownView } from "./MarkdownView";

export interface UserMessageBubbleProps {
  /** Message content (markdown supported) */
  content: string;
  /** Additional className for the outer container */
  className?: string;
  /** Callback when a URL is clicked */
  onUrlClick?: (url: string) => void;
  /** Callback when a file path is clicked */
  onFileClick?: (path: string) => void;
}

/**
 * UserMessageBubble — right-aligned user message bubble.
 *
 * Matches the original Craft design:
 * - `rounded-[16px]` with no special bottom-right corner
 * - `max-w-[80%]` width cap
 * - `bg-user-message-bubble` (foreground at 5% opacity)
 * - `px-5 py-3.5` padding
 * - Internal content rendered via MarkdownView (minimal mode)
 */
export function UserMessageBubble({
  content,
  className,
}: UserMessageBubbleProps) {
  return (
    <div
      className={cn(
        "max-w-[80%] bg-user-message-bubble rounded-[16px] break-words min-w-0 select-text",
        "px-5 py-3.5 text-[15px] leading-[1.58]",
        className,
      )}
    >
      <MarkdownView
        streaming={false}
        className="text-sm [&_a]:underline [&_code]:bg-foreground/10 [&_p]:whitespace-pre-wrap [&_p]:m-0"
      >
        {content}
      </MarkdownView>
    </div>
  );
}
