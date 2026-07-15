"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { cn } from "../../lib/utils";
import { IconLoader2, IconCopy, IconCheck, IconFileText, IconListCheck } from "@tabler/icons-react";
import { AcceptPlanDropdown } from "./AcceptPlanDropdown";

// ============================================================================
// Buffering Configuration (aligned with Craft)
// ============================================================================

const BUFFER_CONFIG = {
  MIN_WORDS_STANDARD: 40,
  MIN_WORDS_CODE: 15,
  MIN_WORDS_LIST: 20,
  MIN_WORDS_QUESTION: 8,
  MIN_WORDS_HEADER: 12,
  MIN_BUFFER_MS: 500,
  MAX_BUFFER_MS: 2500,
  TIMEOUT_MIN_WORDS: 5,
  HIGH_WORD_COUNT: 60,
  CONTENT_THROTTLE_MS: 300,
} as const;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter((w) => w.length > 0).length;
}

function hasCodeBlock(text: string): boolean {
  return /```/.test(text);
}

function hasList(text: string): boolean {
  return /^\s*[-*•]\s/m.test(text) || /^\s*\d+\.\s/m.test(text);
}

function hasHeader(text: string): boolean {
  return /^#{1,4}\s/m.test(text);
}

function hasStructure(text: string): boolean {
  if (/[.!?:]\s*$/.test(text.trimEnd())) return true;
  if (/\n\s*\n/.test(text)) return true;
  if (hasCodeBlock(text)) return true;
  return false;
}

function isQuestion(text: string): boolean {
  return /\?\s*$/.test(text.trim());
}

function shouldShowContent(
  text: string,
  isStreaming: boolean,
  streamStartTime?: number,
): { shouldShow: boolean; reason: string; wordCount: number } {
  const wordCount = countWords(text);
  if (!isStreaming) {
    return { shouldShow: true, reason: "complete", wordCount };
  }
  const elapsed = streamStartTime ? Date.now() - streamStartTime : 0;
  if (elapsed < BUFFER_CONFIG.MIN_BUFFER_MS) {
    return { shouldShow: false, reason: "min_time", wordCount };
  }
  if (elapsed > BUFFER_CONFIG.MAX_BUFFER_MS && wordCount >= BUFFER_CONFIG.TIMEOUT_MIN_WORDS) {
    return { shouldShow: true, reason: "timeout", wordCount };
  }
  if (hasCodeBlock(text) && wordCount >= BUFFER_CONFIG.MIN_WORDS_CODE) {
    return { shouldShow: true, reason: "code_block", wordCount };
  }
  if (hasHeader(text) && wordCount >= BUFFER_CONFIG.MIN_WORDS_HEADER) {
    return { shouldShow: true, reason: "header", wordCount };
  }
  if (hasList(text) && wordCount >= BUFFER_CONFIG.MIN_WORDS_LIST) {
    return { shouldShow: true, reason: "list", wordCount };
  }
  if (isQuestion(text) && wordCount >= BUFFER_CONFIG.MIN_WORDS_QUESTION) {
    return { shouldShow: true, reason: "question", wordCount };
  }
  if (wordCount >= BUFFER_CONFIG.MIN_WORDS_STANDARD && hasStructure(text)) {
    return { shouldShow: true, reason: "threshold_met", wordCount };
  }
  if (wordCount >= BUFFER_CONFIG.HIGH_WORD_COUNT) {
    return { shouldShow: true, reason: "high_word_count", wordCount };
  }
  return { shouldShow: false, reason: "buffering", wordCount };
}

// ============================================================================
// Types
// ============================================================================

export interface ResponseCardProps {
  text: string
  isStreaming: boolean
  streamStartTime?: number
  variant?: 'response' | 'plan'
  sessionId?: string
  messageId?: string
  onAccept?: () => void
  onAcceptWithCompact?: () => void
  isLastResponse?: boolean
  showAcceptPlan?: boolean
  compactMode?: boolean
  onBranch?: (messageId: string) => void
  onPopOut?: (text: string) => void
}

// ============================================================================
// Component
// ============================================================================

export function ResponseCard({
  text,
  isStreaming,
  streamStartTime: externalStreamStartTime,
  variant = 'response',
  sessionId: _sessionId,
  messageId: _messageId,
  onAccept,
  onAcceptWithCompact,
  isLastResponse,
  showAcceptPlan,
  compactMode: _compactMode,
  onBranch: _onBranch,
  onPopOut,
}: ResponseCardProps) {
  const streamStartTimeRef = useRef<number | undefined>(externalStreamStartTime);
  const [displayedText, setDisplayedText] = useState(text);
  const [copied, setCopied] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const decision = useMemo(
    () => shouldShowContent(text, isStreaming, streamStartTimeRef.current),
    [text, isStreaming],
  );

  useEffect(() => {
    if (isStreaming && !streamStartTimeRef.current) {
      streamStartTimeRef.current = Date.now();
    }
    if (!isStreaming) {
      streamStartTimeRef.current = undefined;
    }
  }, [isStreaming]);

  useEffect(() => {
    if (decision.shouldShow) {
      setDisplayedText(text);
    }
  }, [decision.shouldShow, text]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* noop */ }
  }, [text]);

  const handleAccept = useCallback(() => {
    setAccepted(true);
    onAccept?.();
  }, [onAccept]);

  const handleAcceptWithCompact = useCallback(() => {
    setAccepted(true);
    onAcceptWithCompact?.();
  }, [onAcceptWithCompact]);

  const isBuffering = isStreaming && !decision.shouldShow;
  const showContent = displayedText && displayedText.length > 0;
  const isPlan = variant === 'plan';

  return (
    <div className="group relative">
      <div
        className={cn(
          "bg-background shadow-minimal rounded-[8px] overflow-hidden",
          isPlan && "border border-success/20",
        )}
      >
        {isPlan && (
          <div className="flex items-center gap-2 px-4 pt-3 pb-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold uppercase tracking-wider bg-success/10 text-success">
              <IconListCheck className="h-3 w-3" />
              Plan
            </span>
            {accepted && (
              <span className="text-[11px] text-muted-foreground">已接受</span>
            )}
          </div>
        )}

        <div className="pl-[22px] pr-[16px] py-3 text-sm">
          {isBuffering && !showContent && (
            <div className="flex items-center gap-2 text-muted-foreground">
              <IconLoader2 className="h-3.5 w-3.5 animate-spin" />
              <span className="text-sm">思考中...</span>
            </div>
          )}

          {showContent ? (
            <div className="whitespace-pre-wrap break-words">
              {displayedText}
            </div>
          ) : isStreaming && !isBuffering ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <IconLoader2 className="h-3.5 w-3.5 animate-spin" />
              <span className="text-sm">思考中...</span>
            </div>
          ) : null}
        </div>

        {showContent && (
          <div className="pl-4 pr-2.5 py-2 border-t border-border/30 flex items-center justify-between bg-muted/20">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 text-[13px] transition-colors text-muted-foreground hover:text-foreground"
              >
                {copied ? (
                  <>
                    <IconCheck className="w-3 h-3 text-success" />
                    <span className="text-success">已复制</span>
                  </>
                ) : (
                  <>
                    <IconCopy className="w-3 h-3" />
                    <span>复制</span>
                  </>
                )}
              </button>
              {onPopOut && (
                <button
                  type="button"
                  onClick={() => onPopOut(text)}
                  className="flex items-center gap-1.5 text-[13px] transition-colors text-muted-foreground hover:text-foreground"
                >
                  <IconFileText className="w-3 h-3" />
                  <span>Markdown</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {isPlan && onAccept && !accepted && showAcceptPlan !== false && (
        <div className="flex justify-end mt-2">
          <AcceptPlanDropdown
            onAccept={handleAccept}
            onAcceptWithCompact={handleAcceptWithCompact}
          />
        </div>
      )}
    </div>
  );
}
