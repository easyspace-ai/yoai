"use client";

import { useEffect, useState } from "react";
import { Button } from "@workbench/ui/button";
import { useDockviewStore } from "@/lib/layout/dockview-store";
import type { PanelProps } from "@/lib/layout/panel-registry";
import { Input } from "@workbench/ui/input";
import { Badge } from "@workbench/ui/badge";
import { Spinner } from "@workbench/ui/spinner";
import { useAgentStore } from "@/stores/agent-store";
import { agentApi, type InstructionFile, type AgentMemory } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import {
  IconArrowLeft,
  IconRobot,
  IconTool,
  IconSparkles,
  IconShield,
  IconSearch,
  IconDeviceDesktop,
  IconPalette,
  IconFileText,
  IconPuzzle,
  IconDatabase,
  IconServer,
  IconSettings,
  IconPlus,
  IconTrash,
  IconDeviceFloppy,
  IconRefresh,
  IconCheck,
  IconX,
} from "@tabler/icons-react";

const ROLE_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  ceo: { label: "CEO", icon: IconRobot, color: "bg-amber-500/10 text-amber-500 border-amber-500/20" },
  worker: { label: "Worker", icon: IconTool, color: "bg-blue-500/10 text-blue-500 border-blue-500/20" },
  specialist: { label: "Specialist", icon: IconSparkles, color: "bg-purple-500/10 text-purple-500 border-purple-500/20" },
  assistant: { label: "Assistant", icon: IconDeviceDesktop, color: "bg-teal-500/10 text-teal-500 border-teal-500/20" },
  security: { label: "Security", icon: IconShield, color: "bg-red-500/10 text-red-500 border-red-500/20" },
  qa: { label: "QA", icon: IconSearch, color: "bg-green-500/10 text-green-500 border-green-500/20" },
  devops: { label: "DevOps", icon: IconPalette, color: "bg-orange-500/10 text-orange-500 border-orange-500/20" },
};

const STATUS_DOT: Record<string, string> = {
  idle: "bg-emerald-400",
  working: "bg-amber-400 animate-pulse",
  paused: "bg-slate-400",
  stopped: "bg-red-400",
  pending_approval: "bg-violet-400 animate-pulse",
};

type TabKey = "overview" | "instructions" | "skills" | "memory" | "mcp" | "settings";

const SPECIALIST_TYPES: Record<string, { label: string; description: string }> = {
  workflow: { label: "Workflow Agent", description: "Orchestrates multi-step automation workflows" },
  writing: { label: "Writing Agent", description: "AI-powered writing assistant with templates" },
  ppt: { label: "PPT Agent", description: "Presentation generation and formatting" },
  rss: { label: "RSS Agent", description: "Feed monitoring, filtering, and digest creation" },
};

export default function AgentDetailPage({ agentDetailId }: PanelProps) {
  const id = agentDetailId || undefined;
  const backToAgents = useDockviewStore((s) => s.backToAgents);
  const {
    selectedAgent,
    instructions,
    skills,
    memories,
    mcpConfig,
    detailLoading,
    selectAgent,
    loadInstructions,
    loadSkills,
    loadMemory,
    loadMcpConfig,
    updateAgent,
    updateStatus,
  } = useAgentStore();
  const t = useI18n().agents.detail;

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (id) {
      const load = async () => {
        await selectAgent(id);
        loadInstructions();
        loadSkills();
        loadMemory();
        loadMcpConfig();
      };
      load();
    }
  }, [id]);

  if (detailLoading || !selectedAgent) {
    return (
      <div className="flex items-center justify-center h-full">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }

  const roleConfig = ROLE_CONFIG[selectedAgent.role] || ROLE_CONFIG.worker;
  const RoleIcon = roleConfig.icon;

  const handleStatusToggle = async () => {
    const newStatus = selectedAgent.status === "idle" ? "paused" : "idle";
    await updateStatus(selectedAgent.id, newStatus);
  };

  const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
    { key: "overview", label: t.tabs.overview, icon: IconRobot },
    { key: "instructions", label: t.tabs.instructions, icon: IconFileText },
    { key: "skills", label: t.tabs.skills, icon: IconPuzzle },
    { key: "memory", label: t.tabs.memory, icon: IconDatabase },
    { key: "mcp", label: t.tabs.mcp, icon: IconServer },
    { key: "settings", label: t.tabs.settings, icon: IconSettings },
  ];

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center h-10 px-4 border-b border-border shrink-0 gap-3">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={backToAgents}>
          <IconArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center text-base">
            {selectedAgent.icon || "🤖"}
          </div>
          <div>
            <h1 className="text-sm font-semibold">{selectedAgent.name}</h1>
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className={`text-[10px] h-4 px-1.5 ${roleConfig.color}`}>
                <RoleIcon className="h-2.5 w-2.5 mr-1" />
                {roleConfig.label}
              </Badge>
              <div className={`h-2 w-2 rounded-full ${STATUS_DOT[selectedAgent.status] || "bg-slate-400"}`} />
              <span className="text-[10px] text-muted-foreground capitalize">
                {selectedAgent.status.replace("_", " ")}
              </span>
            </div>
          </div>
        </div>
        <div className="flex-1" />
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={handleStatusToggle}
        >
          {selectedAgent.status === "idle" ? t.pause : t.resume}
        </Button>
      </div>

      <div className="flex items-center h-9 px-4 border-b border-border shrink-0 gap-0.5 bg-muted/30">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              className={`flex items-center gap-1.5 h-7 px-3 text-xs rounded-t-sm transition-colors ${
                activeTab === tab.key
                  ? "bg-background text-foreground border border-border border-b-transparent -mb-px"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}
              onClick={() => setActiveTab(tab.key)}
            >
              <Icon className="h-3 w-3" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === "overview" && <OverviewTab agent={selectedAgent} updateAgent={updateAgent} />}
        {activeTab === "instructions" && (
          <InstructionsTab
            agentId={selectedAgent.id}
            instructions={instructions}
            onRefresh={loadInstructions}
          />
        )}
        {activeTab === "skills" && (
          <SkillsTab
            agentId={selectedAgent.id}
            skills={skills}
            onRefresh={loadSkills}
          />
        )}
        {activeTab === "memory" && (
          <MemoryTab
            agentId={selectedAgent.id}
            memories={memories}
            onRefresh={loadMemory}
          />
        )}
        {activeTab === "mcp" && (
          <McpTab
            agentId={selectedAgent.id}
            config={mcpConfig}
            onRefresh={loadMcpConfig}
          />
        )}
        {activeTab === "settings" && (
          <SettingsTab
            agent={selectedAgent}
            updateAgent={updateAgent}
          />
        )}
      </div>
    </div>
  );
}

function OverviewTab({
  agent,
  updateAgent,
}: {
  agent: ReturnType<typeof useAgentStore.getState>["selectedAgent"];
  updateAgent: ReturnType<typeof useAgentStore.getState>["updateAgent"];
}) {
  const t = useI18n().agents.detail.overview;
  if (!agent) return null;

  const fields: { label: string; value: string }[] = [
    { label: t.agentId, value: agent.agent_id || "—" },
    { label: t.displayName, value: agent.agent_display_name || agent.name },
    { label: t.model, value: agent.model || "default" },
    { label: t.mode, value: agent.mode || "default" },
    { label: t.billing, value: agent.billing_type || "—" },
    { label: t.maxConcurrentSessions, value: String(agent.max_concurrent_sessions) },
    { label: t.budget, value: agent.budget_monthly_cents > 0 ? `$${(agent.budget_monthly_cents / 100).toFixed(2)}/mo` : t.unlimited },
    { label: t.autoApprove, value: agent.auto_approve ? t.yes : t.no },
    { label: t.cliPassthrough, value: agent.cli_passthrough ? t.yes : t.no },
    { label: t.cooldown, value: `${agent.cooldown_sec}s` },
    { label: t.failureThreshold, value: agent.failure_threshold != null ? String(agent.failure_threshold) : "—" },
    { label: t.created, value: new Date(agent.created_at).toLocaleString() },
    { label: t.updated, value: new Date(agent.updated_at).toLocaleString() },
  ];

  const specialistType = agent.settings && typeof agent.settings === "object" && "specialist_type" in agent.settings
    ? String((agent.settings as Record<string, unknown>).specialist_type)
    : undefined;
  const specialistInfo = specialistType ? SPECIALIST_TYPES[specialistType] : undefined;

  return (
    <div className="p-4 space-y-4">
      {specialistInfo && (
        <div className="p-3 rounded-lg border border-purple-500/20 bg-purple-500/5">
          <div className="flex items-center gap-2">
            <IconSparkles className="h-4 w-4 text-purple-500" />
            <span className="text-sm font-semibold">{specialistInfo.label}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">{specialistInfo.description}</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-6 gap-y-3">
        {fields.map((f) => (
          <div key={f.label} className="flex flex-col gap-0.5">
            <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
              {f.label}
            </span>
            <span className="text-xs text-foreground">{f.value}</span>
          </div>
        ))}
      </div>

      {agent.reports_to && (
        <div className="pt-2 border-t border-border">
          <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
            {t.reportsTo}
          </span>
          <p className="text-xs mt-0.5">{agent.reports_to}</p>
        </div>
      )}
    </div>
  );
}

function InstructionsTab({
  agentId,
  instructions,
  onRefresh,
}: {
  agentId: string;
  instructions: InstructionFile[];
  onRefresh: () => void;
}) {
  const t = useI18n().agents.detail.instructions;
  const [editingFile, setEditingFile] = useState<string | null>(null);
  const [newFilename, setNewFilename] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const handleEdit = (inst: InstructionFile) => {
    setEditingFile(inst.filename);
    setContent(inst.content);
  };

  const handleSave = async () => {
    if (!editingFile) return;
    setSaving(true);
    try {
      await agentApi.upsertInstruction(agentId, editingFile, content);
      await onRefresh();
      setEditingFile(null);
    } catch { /* ignore */ }
    setSaving(false);
  };

  const handleCreate = async () => {
    if (!newFilename.trim()) return;
    setSaving(true);
    try {
      await agentApi.upsertInstruction(agentId, newFilename.trim(), "");
      await onRefresh();
      setNewFilename("");
      setShowNew(false);
    } catch { /* ignore */ }
    setSaving(false);
  };

  const handleDelete = async (filename: string) => {
    try {
      await agentApi.deleteInstruction(agentId, filename);
      await onRefresh();
    } catch { /* ignore */ }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border shrink-0">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.title}
        </span>
        <div className="flex items-center gap-1.5">
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRefresh}>
            <IconRefresh className="h-3 w-3" />
          </Button>
          <Button size="sm" className="h-6 text-[10px] gap-1" onClick={() => setShowNew(true)}>
            <IconPlus className="h-3 w-3" />
            {t.addFile}
          </Button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="w-48 shrink-0 border-r border-border overflow-y-auto">
          {showNew && (
            <div className="flex items-center gap-1 px-2 py-1.5 border-b border-border">
              <Input
                className="h-6 text-[11px]"
                placeholder="filename.md"
                value={newFilename}
                onChange={(e) => setNewFilename(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreate();
                  if (e.key === "Escape") setShowNew(false);
                }}
                autoFocus
              />
            </div>
          )}
          {instructions.length === 0 && !showNew ? (
            <div className="p-3 text-[11px] text-muted-foreground text-center">
              {t.noFiles}
            </div>
          ) : (
            instructions.map((inst) => (
              <div
                key={inst.id}
                className={`group flex items-center gap-1.5 px-2 h-7 text-xs cursor-pointer transition-colors ${
                  editingFile === inst.filename
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
                onClick={() => handleEdit(inst)}
              >
                <IconFileText className="h-3 w-3 shrink-0" />
                <span className="flex-1 truncate">{inst.filename}</span>
                {inst.is_entry ? (
                  <Badge variant="secondary" className="h-3.5 px-1 text-[9px]">{t.entry}</Badge>
                ) : null}
                <button
                  className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(inst.filename);
                  }}
                >
                  <IconTrash className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex-1 min-w-0 flex flex-col">
          {editingFile ? (
            <>
              <div className="flex items-center justify-between px-3 h-8 border-b border-border shrink-0">
                <span className="text-[11px] font-mono text-muted-foreground">{editingFile}</span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-5 w-5"
                    onClick={() => setEditingFile(null)}
                  >
                    <IconX className="h-3 w-3" />
                  </Button>
                  <Button
                    size="sm"
                    className="h-6 text-[10px] gap-1"
                    onClick={handleSave}
                    disabled={saving}
                  >
                    <IconDeviceFloppy className="h-3 w-3" />
                    {saving ? t.saving : t.save}
                  </Button>
                </div>
              </div>
              <textarea
                className="flex-1 min-h-0 p-3 text-xs font-mono bg-transparent border-none resize-none outline-none"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={t.placeholder}
              />
            </>
          ) : (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
              {t.selectFile}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SkillsTab({
  agentId,
  skills,
  onRefresh,
}: {
  agentId: string;
  skills: import("@/lib/api").Skill[];
  onRefresh: () => void;
}) {
  const t = useI18n().agents.detail.skills;

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-3">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.title} ({skills.length})
        </span>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRefresh}>
          <IconRefresh className="h-3 w-3" />
        </Button>
      </div>
      {skills.length === 0 ? (
        <div className="text-xs text-muted-foreground py-8 text-center">
          {t.noSkills}
        </div>
      ) : (
        <div className="space-y-2">
          {skills.map((skill) => (
            <div key={skill.id} className="flex items-start gap-3 p-3 rounded-lg border border-border">
              <IconPuzzle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-medium">{skill.name}</h4>
                <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{skill.description}</p>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant="secondary" className="h-4 px-1 text-[9px]">{skill.slug}</Badge>
                  {skill.is_system && (
                    <Badge variant="outline" className="h-4 px-1 text-[9px]">{t.system}</Badge>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function MemoryTab({
  agentId,
  memories,
  onRefresh,
}: {
  agentId: string;
  memories: AgentMemory[];
  onRefresh: (layer?: string) => void;
}) {
  const t = useI18n().agents.detail.memory;
  const [layer, setLayer] = useState("operating");
  const [showNew, setShowNew] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [newContent, setNewContent] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = memories.filter((m) => m.layer === layer);

  const handleSave = async () => {
    if (!newKey.trim()) return;
    setSaving(true);
    try {
      await agentApi.upsertMemory(agentId, { layer, key: newKey.trim(), content: newContent });
      await onRefresh(layer);
      setNewKey("");
      setNewContent("");
      setShowNew(false);
    } catch { /* ignore */ }
    setSaving(false);
  };

  const handleDelete = async (entryId: string) => {
    try {
      await agentApi.deleteMemory(agentId, entryId);
      await onRefresh(layer);
    } catch { /* ignore */ }
  };

  const LAYERS = [
    { key: "operating", label: t.layerOperating },
    { key: "long_term", label: t.layerLongTerm },
    { key: "episodic", label: t.layerEpisodic },
  ];

  const layerLabel = LAYERS.find((l) => l.key === layer)?.label || layer;

  return (
    <div className="p-4">
      <div className="flex items-center gap-1 mb-3">
        {LAYERS.map((l) => (
          <button
            key={l.key}
            className={`px-2.5 h-6 text-[10px] font-medium rounded-sm transition-colors ${
              layer === l.key
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => setLayer(l.key)}
          >
            {l.label}
          </button>
        ))}
        <div className="flex-1" />
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onRefresh(layer)}>
          <IconRefresh className="h-3 w-3" />
        </Button>
        <Button size="sm" className="h-6 text-[10px] gap-1" onClick={() => setShowNew(true)}>
          <IconPlus className="h-3 w-3" />
          {t.add}
        </Button>
      </div>

      {showNew && (
        <div className="p-3 mb-3 rounded-lg border border-border space-y-2 bg-muted/30">
          <Input
            className="h-7 text-xs"
            placeholder={t.key}
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
          />
          <textarea
            className="w-full min-h-[60px] rounded-md border border-input bg-background px-2 py-1 text-xs resize-y"
            placeholder={t.value}
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
          />
          <div className="flex gap-1 justify-end">
            <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={() => setShowNew(false)}>
              {t.cancel}
            </Button>
            <Button size="sm" className="h-6 text-[10px]" onClick={handleSave} disabled={saving}>
              {t.save}
            </Button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="text-xs text-muted-foreground py-8 text-center">
          {t.noMemories.replace("{layer}", layerLabel)}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((m) => (
            <div key={m.id} className="group flex items-start gap-3 p-3 rounded-lg border border-border">
              <IconDatabase className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-medium">{m.key}</span>
                  <Badge variant="secondary" className="h-4 px-1 text-[9px]">{m.layer}</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 line-clamp-3">{m.content}</p>
              </div>
              <button
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive shrink-0"
                onClick={() => handleDelete(m.id)}
              >
                <IconTrash className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function McpTab({
  agentId,
  config,
  onRefresh,
}: {
  agentId: string;
  config: ReturnType<typeof useAgentStore.getState>["mcpConfig"];
  onRefresh: () => void;
}) {
  const t = useI18n().agents.detail.mcp;
  const [enabled, setEnabled] = useState(config?.enabled ?? false);
  const [serversJson, setServersJson] = useState(
    config?.servers ? JSON.stringify(config.servers, null, 2) : "{}"
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(config?.enabled ?? false);
    setServersJson(config?.servers ? JSON.stringify(config.servers, null, 2) : "{}");
  }, [config]);

  const handleSave = async () => {
    setSaving(true);
    try {
      let servers: Record<string, unknown> = {};
      try { servers = JSON.parse(serversJson); } catch { /* use empty */ }
      await agentApi.upsertMcpConfig(agentId, { enabled, servers });
      await onRefresh();
    } catch { /* ignore */ }
    setSaving(false);
  };

  return (
    <div className="p-4 max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.title}
        </span>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRefresh}>
          <IconRefresh className="h-3 w-3" />
        </Button>
      </div>

      <label className="flex items-center gap-2 cursor-pointer">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="rounded"
        />
        <span className="text-xs">{t.enable}</span>
      </label>

      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.servers}
        </label>
        <textarea
          className="w-full min-h-[200px] rounded-md border border-input bg-background px-3 py-2 text-xs font-mono resize-y"
          value={serversJson}
          onChange={(e) => setServersJson(e.target.value)}
        />
      </div>

      <Button size="sm" className="h-7 text-xs gap-1.5" onClick={handleSave} disabled={saving}>
        <IconDeviceFloppy className="h-3 w-3" />
        {saving ? t.saving : t.save}
      </Button>
    </div>
  );
}

function SettingsTab({
  agent,
  updateAgent,
}: {
  agent: NonNullable<ReturnType<typeof useAgentStore.getState>["selectedAgent"]>;
  updateAgent: ReturnType<typeof useAgentStore.getState>["updateAgent"];
}) {
  const t = useI18n().agents.detail.settings;
  const specialistType = agent.settings && typeof agent.settings === "object" && "specialist_type" in agent.settings
    ? String((agent.settings as Record<string, unknown>).specialist_type)
    : "";

  const [specialist, setSpecialist] = useState(specialistType);
  const [model, setModel] = useState(agent.model || "");
  const [maxSessions, setMaxSessions] = useState(agent.max_concurrent_sessions);
  const [cooldown, setCooldown] = useState(agent.cooldown_sec);
  const [autoApprove, setAutoApprove] = useState(agent.auto_approve);
  const [cliPassthrough, setCliPassthrough] = useState(agent.cli_passthrough);
  const [budget, setBudget] = useState(agent.budget_monthly_cents / 100);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    const currentSettings = (agent.settings as Record<string, unknown>) || {};
    await updateAgent(agent.id, {
      model,
      max_concurrent_sessions: maxSessions,
      cooldown_sec: cooldown,
      auto_approve: autoApprove,
      cli_passthrough: cliPassthrough,
      budget_monthly_cents: Math.round(budget * 100),
      settings: { ...currentSettings, specialist_type: specialist || undefined },
    });
    setSaving(false);
  };

  return (
    <div className="p-4 max-w-xl space-y-4">
      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.specialistType}
        </label>
        <select
          className="w-full h-8 text-xs rounded-md border border-input bg-background px-2 text-foreground"
          value={specialist}
          onChange={(e) => setSpecialist(e.target.value)}
        >
          <option value="">{t.noneGeneral}</option>
          {Object.entries(SPECIALIST_TYPES).map(([key, info]) => (
            <option key={key} value={key}>{info.label}</option>
          ))}
        </select>
        {specialist && SPECIALIST_TYPES[specialist] && (
          <p className="text-[11px] text-muted-foreground">
            {SPECIALIST_TYPES[specialist].description}
          </p>
        )}
      </div>

      <hr className="border-border" />

      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.model}
        </label>
        <Input className="h-8 text-xs" value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. claude-sonnet-4-20250514" />
      </div>

      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.maxConcurrentSessions}
        </label>
        <Input className="h-8 text-xs" type="number" value={maxSessions} onChange={(e) => setMaxSessions(Number(e.target.value))} />
      </div>

      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.cooldownSeconds}
        </label>
        <Input className="h-8 text-xs" type="number" value={cooldown} onChange={(e) => setCooldown(Number(e.target.value))} />
      </div>

      <div className="space-y-1.5">
        <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
          {t.monthlyBudget}
        </label>
        <Input className="h-8 text-xs" type="number" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
      </div>

      <hr className="border-border" />

      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={autoApprove} onChange={(e) => setAutoApprove(e.target.checked)} className="rounded" />
        <span className="text-xs">{t.autoApprove}</span>
      </label>

      <label className="flex items-center gap-2 cursor-pointer">
        <input type="checkbox" checked={cliPassthrough} onChange={(e) => setCliPassthrough(e.target.checked)} className="rounded" />
        <span className="text-xs">{t.cliPassthrough}</span>
      </label>

      <Button size="sm" className="h-7 text-xs gap-1.5" onClick={handleSave} disabled={saving}>
        <IconDeviceFloppy className="h-3 w-3" />
        {saving ? t.saving : t.save}
      </Button>
    </div>
  );
}
