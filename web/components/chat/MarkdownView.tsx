"use client";

import { memo, useMemo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@workbench/ui/utils";
import { CodeBlock } from "./MarkdownCodeBlock";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Render mode for markdown content, matching the original Craft Markdown.tsx:
 *
 * - 'terminal': Raw output with minimal formatting, monospace
 * - 'minimal': Clean rendering with syntax highlighting (default)
 * - 'full': Rich rendering with styled tables, blockquotes, etc.
 */
export type RenderMode = "terminal" | "minimal" | "full";

export interface MarkdownViewProps {
  /** Raw markdown text */
  children: string;
  /** Render mode */
  mode?: RenderMode;
  /** Whether the source is still streaming */
  streaming?: boolean;
  /** Optional className */
  className?: string;
  /** Callback when a URL is clicked */
  onUrlClick?: (url: string) => void;
  /** Callback when a file path is clicked */
  onFileClick?: (path: string) => void;
}

// ---------------------------------------------------------------------------
// InlineCode — styled inline code
// ---------------------------------------------------------------------------

const InlineCode = memo(function InlineCode({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <code className="bg-muted px-1.5 py-0.5 rounded text-[0.85em] font-mono text-foreground/85">
      {children}
    </code>
  );
});

// ---------------------------------------------------------------------------
// createComponents — build react-markdown components for each mode
// ---------------------------------------------------------------------------

function createComponents(
  mode: RenderMode,
  onUrlClick?: (url: string) => void,
  onFileClick?: (path: string) => void,
): Partial<Components> {
  // Base shared components
  const base: Partial<Components> = {
    // Links — custom click handling
    a: ({ href, children }) => {
      const handleClick = (e: React.MouseEvent) => {
        if (onUrlClick && href) {
          e.preventDefault();
          onUrlClick(href);
        } else if (onFileClick && href && !href.startsWith("http")) {
          e.preventDefault();
          onFileClick(href);
        }
      };
      return (
        <a
          href={href}
          onClick={handleClick}
          className="text-accent hover:underline cursor-pointer"
        >
          {children}
        </a>
      );
    },
    // Inline code
    code: ({ className, children }) => {
      const match = /language-([\w-]+)/.exec(className || "");
      // Heuristic: if there's a language match or content contains newlines, it's a block
      const codeStr = String(children);
      const isBlock = match || codeStr.includes("\n");

      if (isBlock) {
        const code = String(children).replace(/\n$/, "");
        const lang = match?.[1] || undefined;
        return <CodeBlock code={code} language={lang} />;
      }

      return <InlineCode>{children}</InlineCode>;
    },
    pre: ({ children }) => <>{children}</>,
  };

  // --- Terminal mode ---
  if (mode === "terminal") {
    return {
      ...base,
      p: ({ children }) => <p className="my-1 font-mono text-sm">{children}</p>,
      ul: ({ children }) => (
        <ul className="list-disc list-inside my-1 font-mono text-sm">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal list-inside my-1 font-mono text-sm">{children}</ol>
      ),
      li: ({ children }) => <li className="my-0.5">{children}</li>,
      table: ({ children }) => (
        <table className="my-2 font-mono text-sm">{children}</table>
      ),
      th: ({ children }) => <th className="text-left pr-4">{children}</th>,
      td: ({ children }) => <td className="pr-4">{children}</td>,
      h1: ({ children }) => <h1 className="font-bold text-sm mt-2 mb-1">{children}</h1>,
      h2: ({ children }) => <h2 className="font-bold text-sm mt-2 mb-1">{children}</h2>,
      h3: ({ children }) => <h3 className="font-semibold text-sm mt-1 mb-1">{children}</h3>,
      blockquote: ({ children }) => (
        <blockquote className="border-l-2 border-muted-foreground/30 pl-2 my-1 text-muted-foreground">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-2 border-border" />,
    };
  }

  // --- Minimal mode (default) ---
  if (mode === "minimal") {
    return {
      ...base,
      p: ({ children }) => <p className="my-2 leading-relaxed">{children}</p>,
      ul: ({ children, className }) => (
        <ul
          className={cn(
            "my-2 space-y-1 ps-[16px] pe-2 list-disc marker:text-muted-foreground/40",
            className?.includes("contains-task-list") &&
              "list-none ps-0 marker:content-none",
          )}
        >
          {children}
        </ul>
      ),
      ol: ({ children, className }) => (
        <ol className={cn("my-2 space-y-1 pl-6 list-decimal", className)}>
          {children}
        </ol>
      ),
      li: ({ children, className }) => (
        <li className={cn(className?.includes("task-list-item") && "list-none")}>
          {children}
        </li>
      ),
      input: ({ type, checked }) => {
        if (type === "checkbox") {
          return (
            <input
              type="checkbox"
              checked={checked}
              readOnly
              className="mr-2 rounded border-muted-foreground align-middle"
            />
          );
        }
        return <input type={type} />;
      },
      table: ({ children }) => (
        <div className="my-3 overflow-x-auto">
          <table className="min-w-full text-sm">{children}</table>
        </div>
      ),
      thead: ({ children }) => <thead className="border-b">{children}</thead>,
      th: ({ children }) => (
        <th className="text-left py-2 px-3 font-semibold text-muted-foreground">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="py-2 px-3 border-b border-border/50">{children}</td>
      ),
      h1: ({ children }) => (
        <h1 className="font-sans text-[16px] font-bold mt-5 mb-3">{children}</h1>
      ),
      h2: ({ children }) => (
        <h2 className="font-sans text-[16px] font-semibold mt-4 mb-3">{children}</h2>
      ),
      h3: ({ children }) => (
        <h3 className="font-sans text-[15px] font-semibold mt-4 mb-2">{children}</h3>
      ),
      blockquote: ({ children }) => (
        <blockquote className="border-l-2 border-muted-foreground/30 pl-3 my-2 text-muted-foreground italic">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-4 border-border" />,
      strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
      em: ({ children }) => <em className="italic">{children}</em>,
    };
  }

  // --- Full mode ---
  return {
    ...base,
    p: ({ children }) => <p className="my-3 leading-relaxed">{children}</p>,
    ul: ({ children, className }) => (
      <ul
        className={cn(
          "my-3 space-y-1.5 ps-[16px] pe-2 list-disc marker:text-muted-foreground/40",
          className?.includes("contains-task-list") &&
            "list-none ps-0 marker:content-none",
        )}
      >
        {children}
      </ul>
    ),
    ol: ({ children, className }) => (
      <ol className={cn("my-3 space-y-1.5 pl-6 list-decimal", className)}>
        {children}
      </ol>
    ),
    li: ({ children, className }) => (
      <li
        className={cn(
          "leading-relaxed",
          className?.includes("task-list-item") && "list-none",
        )}
      >
        {children}
      </li>
    ),
    input: ({ type, checked }) => {
      if (type === "checkbox") {
        return (
          <input
            type="checkbox"
            checked={checked}
            readOnly
            className="mr-2 rounded border-muted-foreground"
          />
        );
      }
      return <input type={type} />;
    },
    table: ({ children }) => (
      <div className="my-4 overflow-x-auto rounded-md border">
        <table className="min-w-full divide-y divide-border">{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead className="bg-muted/50">{children}</thead>,
    tbody: ({ children }) => (
      <tbody className="divide-y divide-border">{children}</tbody>
    ),
    th: ({ children }) => (
      <th className="text-left py-3 px-4 font-semibold text-sm">{children}</th>
    ),
    td: ({ children }) => <td className="py-3 px-4 text-sm">{children}</td>,
    tr: ({ children }) => (
      <tr className="hover:bg-muted/30 transition-colors">{children}</tr>
    ),
    h1: ({ children }) => (
      <h1 className="font-sans text-[16px] font-bold mt-7 mb-4">{children}</h1>
    ),
    h2: ({ children }) => (
      <h2 className="font-sans text-[16px] font-semibold mt-6 mb-3">{children}</h2>
    ),
    h3: ({ children }) => (
      <h3 className="font-sans text-[15px] font-semibold mt-5 mb-3">{children}</h3>
    ),
    h4: ({ children }) => (
      <h4 className="text-[14px] font-semibold mt-3 mb-1">{children}</h4>
    ),
    blockquote: ({ children }) => (
      <blockquote className="border-l-4 border-foreground/30 bg-muted/30 pl-4 pr-3 py-2 my-3 rounded-r-md">
        {children}
      </blockquote>
    ),
    hr: () => <hr className="my-6 border-border" />,
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    del: ({ children }) => (
      <del className="line-through text-muted-foreground">{children}</del>
    ),
  };
}

// ---------------------------------------------------------------------------
// MarkdownView
// ---------------------------------------------------------------------------

export function MarkdownView({
  children,
  mode = "minimal",
  streaming: _streaming,
  className,
  onUrlClick,
  onFileClick,
}: MarkdownViewProps) {
  const components = useMemo(
    () => createComponents(mode, onUrlClick, onFileClick),
    [mode, onUrlClick, onFileClick],
  );

  return (
    <div className={cn("markdown-content", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/**
 * MemoizedMarkdown — optimized for streaming scenarios.
 * Only re-renders when content or mode changes.
 */
export const MemoizedMarkdown = memo(
  MarkdownView,
  (prevProps, nextProps) => {
    return (
      prevProps.children === nextProps.children &&
      prevProps.mode === nextProps.mode
    );
  },
);
MemoizedMarkdown.displayName = "MemoizedMarkdown";
