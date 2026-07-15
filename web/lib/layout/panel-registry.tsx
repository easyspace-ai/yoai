import { lazy, type ComponentType } from "react";
import type { PanelId } from "./dockview-store";

/**
 * Panel component props passed by dockview-react.
 * Each panel receives an API object for interacting with its container.
 */
export interface PanelProps {
  params?: Record<string, string>;
  agentDetailId?: string | null;
  designProjectId?: string | null;
}

export interface PanelDefinition {
  id: PanelId;
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: ComponentType<any>;
}

// Lazy-load each page component as a dockview panel
const ChatPanel = lazy(() => import("@/app/chat/page").then((m) => ({ default: m.default })));
const KnowledgePanel = lazy(() =>
  import("@/app/knowledge/page").then((m) => ({ default: m.default })),
);
const FeedPanel = lazy(() => import("@/app/feed/page").then((m) => ({ default: m.default })));
const WorkflowPanel = lazy(() =>
  import("@/app/workflow/page").then((m) => ({ default: m.default })),
);
const WritingPanel = lazy(() =>
  import("@/app/writing/page").then((m) => ({ default: m.default })),
);
const AgentsPanel = lazy(() => import("@/app/agents/page").then((m) => ({ default: m.default })));
const AgentDetailPanel = lazy(() =>
  import("@/app/agents/[id]/page").then((m) => ({ default: m.default })),
);
const DesignPanel = lazy(() =>
  import("@/app/design/page").then((m) => ({ default: m.default })),
);
const DesignProjectPanel = lazy(() =>
  import("@/app/design/[id]/page").then((m) => ({ default: m.default })),
);
const DesignProjectFullscreenPanel = lazy(() =>
  import("@/app/design/projects/[id]/page").then((m) => ({ default: m.default })),
);
const SettingsPanel = lazy(() =>
  import("@/app/settings/page").then((m) => ({ default: m.default })),
);

export const WORKBENCH_PANELS: Record<PanelId, PanelDefinition> = {
  chat: { id: "chat", label: "Chat", component: ChatPanel },
  knowledge: { id: "knowledge", label: "Knowledge", component: KnowledgePanel },
  feed: { id: "feed", label: "Feed", component: FeedPanel },
  workflow: { id: "workflow", label: "Workflow", component: WorkflowPanel },
  writing: { id: "writing", label: "Writing", component: WritingPanel },
  agents: { id: "agents", label: "Agents", component: AgentsPanel },
  "agent-detail": { id: "agent-detail", label: "Agent Detail", component: AgentDetailPanel },
  design: { id: "design", label: "Design", component: DesignPanel },
  "design-project": { id: "design-project", label: "Design Project", component: DesignProjectPanel },
  settings: { id: "settings", label: "Settings", component: SettingsPanel },
};
