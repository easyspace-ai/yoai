"use client";

import { useEffect, useState } from "react";
import { IconLoader } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { Badge } from "@workbench/ui/badge";
import { cn } from "@workbench/ui/utils";
import {
  listDesignTemplates,
  createDesignProject,
  type DesignTemplate,
} from "@/lib/design/design-api";
import { stashDesignProjectBrief } from "@/lib/design/design-auto-prompt";

type DesignCreateProjectFormProps = {
  workspaceId: string;
  onCreated: () => void;
};

function DesignTemplatePicker({
  selectedId,
  onSelect,
  disabled,
}: {
  selectedId: string | null;
  onSelect: (template: DesignTemplate | null) => void;
  disabled?: boolean;
}) {
  const [templates, setTemplates] = useState<DesignTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDesignTemplates()
      .then((response) => {
        if (!cancelled) setTemplates(response.templates ?? []);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load templates");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <IconLoader className="h-4 w-4 animate-spin" />
        Loading templates...
      </div>
    );
  }

  if (error) return <p className="text-sm text-destructive">{error}</p>;

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <button
        type="button"
        disabled={disabled}
        className={cn(
          "cursor-pointer rounded-lg border border-border p-3 text-left transition-colors hover:bg-accent/30",
          selectedId === null && "border-primary bg-accent/20",
        )}
        onClick={() => onSelect(null)}
      >
        <p className="text-sm font-medium">Blank</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Vite + React starter — good for custom pages.
        </p>
      </button>
      {templates.map((template) => (
        <button
          key={template.id}
          type="button"
          disabled={disabled}
          className={cn(
            "cursor-pointer rounded-lg border border-border p-3 text-left transition-colors hover:bg-accent/30",
            selectedId === template.id && "border-primary bg-accent/20",
          )}
          onClick={() => onSelect(template)}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium">{template.name}</p>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {template.stack && (
                <Badge variant="outline" className="text-[10px] font-normal">
                  {template.stack}
                </Badge>
              )}
              {template.category && (
                <Badge variant="outline" className="text-[10px] font-normal">
                  {template.category}
                </Badge>
              )}
            </div>
          </div>
          {template.description && (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {template.description}
            </p>
          )}
        </button>
      ))}
    </div>
  );
}

export function DesignCreateProjectForm({ workspaceId, onCreated }: DesignCreateProjectFormProps) {
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  const [selectedTemplate, setSelectedTemplate] = useState<DesignTemplate | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    const trimmed = name.trim();
    if (!trimmed || !workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const prompt = brief.trim() || trimmed;
      const project = await createDesignProject(workspaceId, {
        name: trimmed,
        templateId: selectedTemplate?.id,
        kind: "website",
        prompt,
      });
      if (brief.trim() && project.id) {
        stashDesignProjectBrief(project.id, brief.trim());
      }
      setName("");
      setBrief("");
      setSelectedTemplate(null);
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create project");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-lg border border-border p-4 bg-card">
      <h3 className="text-sm font-semibold mb-3">New project from template</h3>
      <div className="flex flex-col gap-3">
        <DesignTemplatePicker
          selectedId={selectedTemplate?.id ?? null}
          onSelect={setSelectedTemplate}
          disabled={loading}
        />
        <Input
          placeholder="Project name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={loading}
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
        />
        <Input
          placeholder="Design brief (optional)"
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          disabled={loading}
        />
        <div className="flex justify-end">
          <Button
            className="gap-1.5"
            disabled={loading || !name.trim()}
            onClick={() => void handleCreate()}
          >
            {loading && <IconLoader className="h-3.5 w-3.5 animate-spin" />}
            Create project
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}
