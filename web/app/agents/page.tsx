"use client";

import { useEffect } from "react";
import { Button } from "@workbench/ui/button";
import { useDockviewStore } from "@/lib/layout/dockview-store";
import { Spinner } from "@workbench/ui/spinner";
import { Badge } from "@workbench/ui/badge";
import { useAgentStore } from "@/stores/agent-store";
import { CreateAgentDialog } from "@/components/agents/create-agent-dialog";
import { useI18n } from "@/lib/i18n";
import {
  IconPlus,
  IconUsers,
  IconRobot,
  IconShield,
  IconSearch,
  IconEye,
  IconPalette,
  IconTool,
  IconSparkles,
  IconDeviceDesktop,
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

export default function AgentsPage() {
  const { agents, agentsLoading, createDialogOpen, loadAgents, setCreateDialogOpen } =
    useAgentStore();
  const t = useI18n().agents.page;

  useEffect(() => {
    loadAgents();
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between h-10 px-4 border-b border-border shrink-0">
        <div className="flex items-center gap-2">
          <IconUsers className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-semibold">{t.title}</span>
          <Badge variant="secondary" className="text-[10px] h-4 px-1.5">
            {agents.length}
          </Badge>
        </div>
        <Button size="sm" className="h-7 gap-1.5" onClick={() => setCreateDialogOpen(true)}>
          <IconPlus className="h-3.5 w-3.5" />
          {t.newAgent}
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {agentsLoading ? (
          <div className="flex items-center justify-center h-32">
            <Spinner className="h-5 w-5" />
          </div>
        ) : agents.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-3">
            <IconRobot className="h-12 w-12 opacity-30" />
            <p className="text-sm">{t.noAgents}</p>
            <Button variant="outline" size="sm" onClick={() => setCreateDialogOpen(true)}>
              <IconPlus className="h-3.5 w-3.5 mr-1" />
              {t.createFirstAgent}
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {agents.map((agent) => (
              <AgentCard key={agent.id} agent={agent} t={t} />
            ))}
          </div>
        )}
      </div>

      <CreateAgentDialog />
    </div>
  );
}

function AgentCard({ agent, t }: { agent: ReturnType<typeof useAgentStore.getState>["agents"][number]; t: ReturnType<typeof useI18n>["agents"]["page"] }) {
  const navigateToAgent = useDockviewStore((s) => s.navigateToAgent);
  const config = ROLE_CONFIG[agent.role] || ROLE_CONFIG.worker;
  const Icon = config.icon;

  return (
    <div className="group border border-border rounded-lg p-4 hover:border-primary/30 transition-all hover:shadow-sm bg-card">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center text-lg">
              {agent.icon || "🤖"}
            </div>
            <div
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card ${STATUS_DOT[agent.status] || "bg-slate-400"}`}
            />
          </div>
          <div>
            <h3 className="text-sm font-semibold leading-tight truncate max-w-[160px]">
              {agent.name}
            </h3>
            <Badge
              variant="outline"
              className={`text-[10px] h-4 px-1.5 mt-0.5 ${config.color}`}
            >
              <Icon className="h-2.5 w-2.5 mr-1" />
              {config.label}
            </Badge>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 text-[11px] text-muted-foreground mb-3">
        <span className="capitalize">{agent.status.replace("_", " ")}</span>
        {agent.budget_monthly_cents > 0 && (
          <span>${(agent.budget_monthly_cents / 100).toFixed(0)}/mo</span>
        )}
        {agent.max_concurrent_sessions > 0 && (
          <span>{agent.max_concurrent_sessions} max sessions</span>
        )}
      </div>

      <div className="flex items-center gap-1 pt-2 border-t border-border">
        <Button
          variant="ghost"
          size="sm"
          className="h-6 text-[11px] gap-1"
          onClick={() => navigateToAgent(agent.id)}
        >
          <IconEye className="h-3 w-3" />
          {t.view}
        </Button>
        <div className="flex-1" />
        {agent.reports_to && (
          <span className="text-[10px] text-muted-foreground">{t.reportsToCeo}</span>
        )}
      </div>
    </div>
  );
}
