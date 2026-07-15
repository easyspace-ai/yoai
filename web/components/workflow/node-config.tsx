"use client";

import { useWorkflowStore } from "@/stores/workflow-store";
import { useI18n } from "@/lib/i18n";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { IconX, IconSettings } from "@tabler/icons-react";

export function NodeConfig() {
  const {
    nodes,
    selectedNodeId,
    nodeConfigOpen,
    setNodeConfigOpen,
    selectNode,
    updateNodeConfig,
  } = useWorkflowStore();
  const t = useI18n().workflow.nodeConfig;

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  if (!nodeConfigOpen || !selectedNode) return null;

  const config = (selectedNode.data.config as Record<string, unknown>) || {};

  const renderField = (field: { key: string; label: string; type: "text" | "number" | "select" | "textarea"; placeholder?: string; options?: string[] }) => {
    const value = config[field.key];
    const stringValue = value !== undefined && value !== null ? String(value) : "";

    switch (field.type) {
      case "select":
        return (
          <select
            className="w-full h-7 text-xs rounded-md border border-input bg-background px-2 text-foreground"
            value={stringValue}
            onChange={(e) =>
              updateNodeConfig(selectedNode.id, { ...config, [field.key]: e.target.value })
            }
          >
            <option value="">{t.select}</option>
            {field.options?.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        );
      case "textarea":
        return (
          <textarea
            className="w-full min-h-[60px] rounded-md border border-input bg-background px-2 py-1 text-xs font-mono resize-y"
            placeholder={field.placeholder}
            value={stringValue}
            onChange={(e) =>
              updateNodeConfig(selectedNode.id, { ...config, [field.key]: e.target.value })
            }
          />
        );
      case "number":
        return (
          <Input
            className="h-7 text-xs"
            type="number"
            placeholder={field.placeholder}
            value={stringValue}
            onChange={(e) =>
              updateNodeConfig(selectedNode.id, { ...config, [field.key]: e.target.value })
            }
          />
        );
      default:
        return (
          <Input
            className="h-7 text-xs"
            placeholder={field.placeholder}
            value={stringValue}
            onChange={(e) =>
              updateNodeConfig(selectedNode.id, { ...config, [field.key]: e.target.value })
            }
          />
        );
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 border-l border-border bg-background">
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
          <IconSettings className="h-3 w-3" />
          {t.configure}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={() => {
            setNodeConfigOpen(false);
            selectNode(null);
          }}
        >
          <IconX className="h-3 w-3" />
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        <div className="space-y-1">
          <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
            {t.nodeType}
          </label>
          <p className="text-xs font-medium text-foreground">
            {String(selectedNode.data.label)}
          </p>
        </div>

        <hr className="border-border" />

        <div className="space-y-1.5">
          <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
            {t.label}
          </label>
          <Input
            className="h-7 text-xs"
            value={String(config.label || selectedNode.data.label || "")}
            onChange={(e) =>
              updateNodeConfig(selectedNode.id, {
                ...config,
                label: e.target.value,
              })
            }
          />
        </div>

        <hr className="border-border" />
        <div className="space-y-1.5">
          <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
            {t.configuration}
          </label>
          {Object.entries(config).filter(([k]) => k !== "label").map(([key, value]) => (
            <div key={key} className="space-y-1.5">
              <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                {key}
              </label>
              <Input
                className="h-7 text-xs"
                value={String(value ?? "")}
                onChange={(e) =>
                  updateNodeConfig(selectedNode.id, {
                    ...config,
                    [key]: e.target.value,
                  })
                }
              />
            </div>
          ))}
        </div>

        <hr className="border-border" />
        <div className="space-y-1.5">
          <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
            {t.rawConfig}
          </label>
          <pre className="p-2 rounded-md bg-muted text-[11px] font-mono text-muted-foreground overflow-x-auto max-h-32">
            {JSON.stringify(config, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
