"use client";

import { cn } from "@workbench/ui/utils";
import { IconSend, IconSquare, IconChevronDown, IconShield, IconShieldExclamation, IconShieldCheck } from "@tabler/icons-react";
import { useRef, useCallback, useMemo, type KeyboardEvent } from "react";
import { useI18n } from "@/lib/i18n";

export type PermissionMode = "safe" | "ask" | "allow-all";

export interface ChatInputProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onStop?: () => void;
  isStreaming: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Currently selected model name */
  modelName?: string;
  /** Available model names */
  models?: string[];
  /** Called when model selection changes */
  onModelChange?: (model: string) => void;
  /** Current permission mode */
  permissionMode?: PermissionMode;
  /** Called when permission mode changes */
  onPermissionModeChange?: (mode: PermissionMode) => void;
}

export function ChatInput({
  value,
  onChange,
  onSend,
  onStop,
  isStreaming,
  disabled,
  placeholder,
  modelName,
  models = [],
  onModelChange,
  permissionMode = "allow-all",
  onPermissionModeChange,
}: ChatInputProps) {
  const t = useI18n().chat.input;
  const resolvedPlaceholder = placeholder ?? t.placeholder;
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const PERMISSION_MODES: { value: PermissionMode; label: string; icon: typeof IconShield }[] = useMemo(
    () => [
      { value: "safe", label: t.safe, icon: IconShield },
      { value: "ask", label: t.ask, icon: IconShieldExclamation },
      { value: "allow-all", label: t.allowAll, icon: IconShieldCheck },
    ],
    [t],
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        if (isStreaming) {
          onStop?.();
        } else {
          onSend();
        }
      }
    },
    [isStreaming, onSend, onStop],
  );

  const adjustHeight = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, []);

  const permMode = PERMISSION_MODES.find((m) => m.value === permissionMode);
  const PermIcon = permMode?.icon ?? IconShield;

  return (
    <div className="p-4 pb-5 shrink-0">
      {/* Composer shell — glass-morphism (Craft style) */}
      <div className={cn(
        "max-w-3xl mx-auto rounded-2xl",
        "bg-card border border-border",
        "shadow-[0_18px_46px_rgba(var(--foreground-rgb),0.04),_0_5px_16px_rgba(var(--foreground-rgb),0.02)]",
        "overflow-hidden",
      )}>
        {/* Permission mode badge + model selector row */}
        {(onPermissionModeChange || (models.length > 0 && onModelChange)) && (
          <div className="flex items-center gap-2 px-3 pt-2.5">
            {/* Permission mode toggle */}
            {onPermissionModeChange && (
              <div className="relative group">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-md border border-border bg-background text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                  onClick={() => {
                    const modes: PermissionMode[] = ["safe", "ask", "allow-all"];
                    const idx = modes.indexOf(permissionMode);
                    onPermissionModeChange(modes[(idx + 1) % modes.length]);
                  }}
                >
                  <PermIcon className="h-3 w-3" />
                  {permMode?.label}
                </button>
              </div>
            )}

            {/* Model selector */}
            {models.length > 0 && onModelChange && (
              <div className="relative">
                <select
                  value={modelName}
                  onChange={(e) => onModelChange(e.target.value)}
                  className="appearance-none h-6 px-2 pr-5 rounded-md border border-border bg-background text-[11px] text-muted-foreground cursor-pointer hover:text-foreground transition-colors focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <IconChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
              </div>
            )}

            <div className="flex-1" />
          </div>
        )}

        {/* Input row */}
        <div className="flex items-end gap-2 p-2.5 pt-1.5">
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                adjustHeight();
              }}
              onKeyDown={handleKeyDown}
              placeholder={resolvedPlaceholder}
              disabled={disabled}
              rows={1}
              className={cn(
                "w-full min-h-[36px] max-h-[200px] resize-none rounded-xl bg-transparent px-2 py-1.5 text-[15px] text-foreground placeholder:text-muted-foreground/60",
                "focus:outline-none",
                "disabled:opacity-50 disabled:cursor-not-allowed",
              )}
            />
          </div>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="h-9 w-9 rounded-full bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground transition-colors flex items-center justify-center shrink-0"
              title={t.stop}
            >
              <IconSquare className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={disabled || !value.trim()}
              className={cn(
                "h-9 w-9 rounded-full bg-foreground text-background hover:bg-foreground/85 flex items-center justify-center shrink-0 transition-all",
                "disabled:opacity-30 disabled:cursor-not-allowed",
                !value.trim() && "opacity-30",
              )}
              title={t.send}
            >
              <IconSend className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
