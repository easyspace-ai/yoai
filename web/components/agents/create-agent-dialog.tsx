"use client";

import { useState, useEffect } from "react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { Spinner } from "@workbench/ui/spinner";
import { useAgentStore } from "@/stores/agent-store";
import { agentApi, type AgentProfile } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  IconRobot,
  IconTool,
  IconSparkles,
  IconDeviceDesktop,
  IconShield,
  IconSearch,
  IconPalette,
  IconChevronDown,
  IconX,
} from "@tabler/icons-react";

const ROLE_OPTIONS: { value: string; label: string; icon: React.ElementType; emoji: string }[] = [
  { value: "ceo", label: "CEO", icon: IconRobot, emoji: "👔" },
  { value: "worker", label: "Worker", icon: IconTool, emoji: "🔧" },
  { value: "specialist", label: "Specialist", icon: IconSparkles, emoji: "✨" },
  { value: "assistant", label: "Assistant", icon: IconDeviceDesktop, emoji: "💻" },
  { value: "security", label: "Security", icon: IconShield, emoji: "🛡️" },
  { value: "qa", label: "QA", icon: IconSearch, emoji: "🔍" },
  { value: "devops", label: "DevOps", icon: IconPalette, emoji: "🚀" },
];

const COMMON_EMOJIS = ["🤖","👔","🔧","✨","💻","🛡️","🔍","🚀","🧠","📊","🎨","⚡","🔥","💡","🎯"];

export function CreateAgentDialog() {
  const {
    agents,
    createDialogOpen,
    setCreateDialogOpen,
    createAgent,
    loadAgents,
  } = useAgentStore();
  const t = useI18n().agents.createDialog;

  const [name, setName] = useState("");
  const [role, setRole] = useState("worker");
  const [icon, setIcon] = useState("🤖");
  const [reportsTo, setReportsTo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  useEffect(() => {
    if (createDialogOpen && agents.length === 0) {
      loadAgents();
    }
  }, [createDialogOpen]);

  useEffect(() => {
    const roleOpt = ROLE_OPTIONS.find((r) => r.value === role);
    if (roleOpt) setIcon(roleOpt.emoji);
  }, [role]);

  if (!createDialogOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t.nameRequired);
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      await createAgent({
        name: name.trim(),
        role,
        icon,
        reports_to: reportsTo || undefined,
      });
      setCreateDialogOpen(false);
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.createFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setName("");
    setRole("worker");
    setIcon("🤖");
    setReportsTo("");
    setShowAdvanced(false);
    setShowEmojiPicker(false);
    setError("");
  };

  const handleClose = () => {
    setCreateDialogOpen(false);
    resetForm();
  };

  const reportableAgents = agents.filter((a) => a.role !== role || true);

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
        onClick={handleClose}
      />

      <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-md bg-background border border-border rounded-xl shadow-2xl p-0 mx-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="text-sm font-semibold">{t.createAgent}</h2>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleClose}>
              <IconX className="h-4 w-4" />
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">{t.name}</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.namePlaceholder}
                autoFocus
                maxLength={64}
              />
            </div>

            <div className="grid grid-cols-[1fr,auto] gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t.role}</label>
                <div className="relative">
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring appearance-none cursor-pointer"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.emoji} {r.label}
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t.icon}</label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="flex h-9 w-12 items-center justify-center rounded-md border border-input bg-transparent text-lg hover:bg-accent transition-colors"
                  >
                    {icon}
                  </button>
                  {showEmojiPicker && (
                    <div className="absolute right-0 top-full mt-1 bg-popover border border-border rounded-lg p-2 shadow-lg z-10 grid grid-cols-5 gap-1">
                      {COMMON_EMOJIS.map((e) => (
                        <button
                          key={e}
                          type="button"
                          onClick={() => { setIcon(e); setShowEmojiPicker(false); }}
                          className="h-8 w-8 flex items-center justify-center rounded hover:bg-accent text-base transition-colors"
                        >
                          {e}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50 border border-border">
              <div className="text-2xl">{icon}</div>
              <div>
                <div className="text-sm font-semibold">{name || t.agentName}</div>
                <div className="text-[11px] text-muted-foreground capitalize">
                  {ROLE_OPTIONS.find((r) => r.value === role)?.label || role}
                </div>
              </div>
            </div>

            {reportableAgents.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t.reportsTo}</label>
                <div className="relative">
                  <select
                    value={reportsTo}
                    onChange={(e) => setReportsTo(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring appearance-none cursor-pointer"
                  >
                    <option value="">{t.noneAutonomous}</option>
                    {reportableAgents.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.icon || "🤖"} {a.name} ({a.role})
                      </option>
                    ))}
                  </select>
                  <IconChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
            >
              <IconChevronDown
                className={`h-3 w-3 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
              />
              {t.advancedSettings}
            </button>

            {showAdvanced && (
              <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/30">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-medium text-muted-foreground uppercase">{t.model}</label>
                    <Input
                      placeholder="claude-sonnet-4"
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-medium text-muted-foreground uppercase">{t.billing}</label>
                    <Input
                      placeholder="per_use"
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-medium text-muted-foreground uppercase">{t.maxSessions}</label>
                    <Input
                      type="number"
                      defaultValue={3}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-medium text-muted-foreground uppercase">{t.budget}</label>
                    <Input
                      type="number"
                      defaultValue={0}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" defaultChecked className="rounded" />
                  {t.autoApprove}
                </label>
              </div>
            )}

            {error && (
              <div className="text-xs text-destructive bg-destructive/10 rounded-md px-3 py-2">
                {error}
              </div>
            )}
          </form>

          <div className="flex items-center justify-end gap-2 px-5 py-4 border-t border-border">
            <Button variant="outline" size="sm" onClick={handleClose} disabled={submitting}>
              {t.cancel}
            </Button>
            <Button size="sm" onClick={handleSubmit} disabled={submitting}>
              {submitting && <Spinner className="h-3.5 w-3.5 mr-1" />}
              {t.create}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
