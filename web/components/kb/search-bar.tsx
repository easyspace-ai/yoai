"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Input } from "@workbench/ui/input";
import { Button } from "@workbench/ui/button";
import { workspaceApi } from "@/lib/api";
import { useKnowledgeStore } from "@/stores/knowledge-store";
import { IconSearch, IconX, IconFileText } from "@tabler/icons-react";

interface SearchBarProps {
  onClose: () => void;
}

export function SearchBar({ onClose }: SearchBarProps) {
  const { selectFile } = useKnowledgeStore();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    try {
      const files = await workspaceApi.search(q);
      setResults(files);
    } catch {
      setResults([]);
    }
  }, []);

  const handleInput = (value: string) => {
    setQuery(value);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => doSearch(value), 300);
  };

  return (
    <div className="absolute top-0 left-0 right-0 z-50 flex flex-col shadow-lg border-b border-border bg-popover">
      <div className="flex items-center gap-2 px-3 h-10">
        <IconSearch className="h-4 w-4 text-muted-foreground shrink-0" />
        <Input
          ref={inputRef}
          className="flex-1 h-7 text-sm border-0 bg-transparent focus-visible:ring-0 px-0"
          placeholder="Search files…"
          value={query}
          onChange={(e) => handleInput(e.target.value)}
        />
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
          <IconX className="h-3.5 w-3.5" />
        </Button>
      </div>

      {query.trim() && (
        <div className="max-h-64 overflow-y-auto border-t border-border">
          {results.length === 0 ? (
            <div className="px-3 py-6 text-center">
              <p className="text-xs text-muted-foreground">No results for &quot;{query}&quot;</p>
            </div>
          ) : (
            results.map((path) => (
              <button
                key={path}
                className="flex items-center gap-2 w-full px-3 py-2 text-left hover:bg-accent transition-colors border-b border-border/50 last:border-0"
                onClick={() => {
                  selectFile(path);
                  onClose();
                }}
              >
                <IconFileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className="text-xs truncate">{path}</span>
              </button>
            ))
          )}
        </div>
      )}

      <div className="flex items-center gap-3 px-3 h-7 border-t border-border text-[10px] text-muted-foreground">
        <span>Esc Close</span>
      </div>
    </div>
  );
}
