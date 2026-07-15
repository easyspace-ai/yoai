"use client";

import { useState, useEffect, useRef } from "react";
import { codeToHtml, type BundledLanguage, type BundledTheme } from "shiki";
import { cn } from "@workbench/ui/utils";
import { IconCheck, IconCopy } from "@tabler/icons-react";

// ---------------------------------------------------------------------------
// Language aliases (maps common short names to Shiki's canonical names)
// ---------------------------------------------------------------------------

const LANGUAGE_ALIASES: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  rb: "ruby",
  rs: "rust",
  kt: "kotlin",
  sh: "shellscript",
  bash: "shellscript",
  zsh: "shellscript",
  fish: "shellscript",
  html: "html",
  css: "css",
  scss: "scss",
  less: "less",
  json: "json",
  yml: "yaml",
  md: "markdown",
  mdx: "markdown",
  sql: "sql",
  graphql: "graphql",
  gql: "graphql",
  cpp: "cpp",
  cs: "csharp",
  vue: "vue",
  svelte: "svelte",
  dockerfile: "dockerfile",
  makefile: "makefile",
  prisma: "prisma",
  toml: "toml",
  xml: "xml",
  go: "go",
  swift: "swift",
  java: "java",
};

const SUPPORTED_LANGUAGES: BundledLanguage[] = [
  "tsx", "typescript", "jsx", "javascript", "js", "ts",
  "python", "go", "rust", "java", "kotlin",
  "c", "cpp", "csharp", "swift", "ruby", "php",
  "css", "scss", "less", "html", "vue", "svelte",
  "json", "yaml", "toml", "xml",
  "shellscript", "sql", "graphql",
  "markdown", "mdx",
  "diff", "dockerfile", "makefile",
];

function resolveLanguage(language?: string): BundledLanguage {
  if (!language) return "text" as BundledLanguage;
  const canonical = LANGUAGE_ALIASES[language.toLowerCase()] || language;
  if (SUPPORTED_LANGUAGES.includes(canonical as BundledLanguage)) {
    return canonical as BundledLanguage;
  }
  return "text" as BundledLanguage;
}

function themeFromDOM(): BundledTheme {
  if (typeof document === "undefined") return "github-dark-dimmed";
  const isDark = document.documentElement.classList.contains("dark");
  return isDark ? "github-dark-dimmed" : "github-light-default";
}

// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------

const htmlCache = new Map<string, string>();

async function highlight(code: string, lang: BundledLanguage, theme: BundledTheme): Promise<string> {
  const key = `${lang}:${theme}:${code}`;
  const cached = htmlCache.get(key);
  if (cached) return cached;

  try {
    const html = await codeToHtml(code, { lang, theme });
    htmlCache.set(key, html);
    return html;
  } catch {
    const fallback = await codeToHtml(code, { lang: "text" as BundledLanguage, theme });
    htmlCache.set(key, fallback);
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// CodeBlock
// ---------------------------------------------------------------------------

export interface CodeBlockProps {
  code: string;
  language?: string;
  className?: string;
}

export function CodeBlock({ code, language, className }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const cancelledRef = useRef(false);

  const lang = resolveLanguage(language);
  const displayLang = language || "text";

  useEffect(() => {
    cancelledRef.current = false;
    setLoading(true);

    const theme = themeFromDOM();
    highlight(code, lang, theme).then((html) => {
      if (!cancelledRef.current) {
        setHighlightedHtml(html);
        setLoading(false);
      }
    });

    return () => {
      cancelledRef.current = true;
    };
  }, [code, lang]);

  // Re-highlight when theme changes (dark/light toggle)
  useEffect(() => {
    const observer = new MutationObserver(() => {
      cancelledRef.current = true;
      const theme = themeFromDOM();
      setLoading(true);
      highlight(code, lang, theme).then((html) => {
        cancelledRef.current = false;
        setHighlightedHtml(html);
        setLoading(false);
      });
    });

    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [code, lang]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard API unavailable
    }
  };

  return (
    <div className={cn("relative group my-2 rounded-[8px] overflow-hidden border bg-muted/30", className)}>
      {/* Header bar */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-muted/50 border-b text-xs">
        <span className="text-muted-foreground font-medium uppercase tracking-wide">
          {displayLang}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="opacity-0 group-hover:opacity-100 transition-opacity h-6 w-6 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/50"
          aria-label="Copy code"
        >
          {copied ? (
            <IconCheck className="h-3.5 w-3.5 text-success" />
          ) : (
            <IconCopy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* Code content */}
      <div className="overflow-x-auto">
        {loading ? (
          <pre className="p-3 text-sm leading-relaxed font-mono text-foreground/80">
            <code>{code}</code>
          </pre>
        ) : (
          <div
            className="p-3 [&_pre]:!bg-transparent [&_pre]:!m-0 [&_pre]:!p-0 [&_pre]:whitespace-pre-wrap [&_pre]:break-all [&_code]:!bg-transparent"
            dangerouslySetInnerHTML={{ __html: highlightedHtml || "" }}
          />
        )}
      </div>
    </div>
  );
}
