import { create } from "zustand";
import type { Node, Edge } from "@xyflow/react";
import { workflowApi, type WorkflowDef as ApiWorkflowDef, type NodeDef, type ExecutionRecord } from "@/lib/api";

export type NodeCategory = "trigger" | "source" | "ai" | "transform" | "flow" | "store" | "notify";

export type { NodeDef, ExecutionRecord };

// Re-export API types
export type WorkflowDef = ApiWorkflowDef;

export interface ExecutionLog {
  id: string;
  workflowId: string;
  status: "running" | "success" | "failed";
  startedAt: string;
  finishedAt?: string;
  logs: string;
  nodeResults: string;
}

export interface NodeTypeInfo {
  type: string;
  label: string;
  category: NodeCategory;
  icon: string;
  description: string;
}

// --- Conversion helpers ---

function apiNodesToCanvas(apiNodes: import("@/lib/api").WorkflowNode[]): Node[] {
  return apiNodes.map((n) => ({
    id: n.id,
    type: "default",
    position: { x: n.position?.x ?? 0, y: n.position?.y ?? 0 },
    data: { label: n.label, type: n.type, config: n.config ?? {} },
  }));
}

function canvasNodesToApi(nodes: Node[]): import("@/lib/api").WorkflowNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: (n.data as Record<string, unknown>)?.type as string ?? "manual",
    label: (n.data as Record<string, unknown>)?.label as string ?? "",
    position: { x: n.position.x, y: n.position.y },
    config: (n.data as Record<string, unknown>)?.config as Record<string, unknown> ?? {},
  }));
}

function apiEdgesToCanvas(apiEdges: import("@/lib/api").WorkflowEdge[]): Edge[] {
  return apiEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourcePort ?? undefined,
    targetHandle: e.targetPort ?? undefined,
    label: e.label,
  }));
}

function canvasEdgesToApi(edges: Edge[]): import("@/lib/api").WorkflowEdge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourcePort: e.sourceHandle ?? undefined,
    targetPort: e.targetHandle ?? undefined,
    label: typeof e.label === "string" ? e.label : undefined,
  }));
}

const NODE_PALETTE: NodeTypeInfo[] = [
  // Triggers
  { type: "cron", label: "Cron", category: "trigger", icon: "Clock", description: "Schedule-based trigger" },
  { type: "webhook", label: "Webhook", category: "trigger", icon: "Webhook", description: "HTTP webhook trigger" },
  { type: "manual", label: "Manual", category: "trigger", icon: "Play", description: "Manual trigger" },
  // Data Sources
  { type: "rss", label: "RSS Fetch", category: "source", icon: "Rss", description: "Fetch RSS feed" },
  { type: "api", label: "API Call", category: "source", icon: "Globe", description: "HTTP API request" },
  { type: "fileWatch", label: "File Watch", category: "source", icon: "FolderOpen", description: "Watch file changes" },
  { type: "kbQuery", label: "KB Query", category: "source", icon: "Search", description: "Search knowledge base" },
  // AI Processing
  { type: "summarize", label: "Summarize", category: "ai", icon: "FileText", description: "AI text summarization" },
  { type: "translate", label: "Translate", category: "ai", icon: "Languages", description: "AI translation" },
  { type: "classify", label: "Classify", category: "ai", icon: "Tag", description: "AI classification" },
  { type: "extractEntities", label: "Entities", category: "ai", icon: "Fingerprint", description: "Entity extraction" },
  { type: "customPrompt", label: "Custom Prompt", category: "ai", icon: "PenLine", description: "Custom AI prompt" },
  // Transform
  { type: "filter", label: "Filter", category: "transform", icon: "Filter", description: "Filter items" },
  { type: "deduplicate", label: "Deduplicate", category: "transform", icon: "CopyX", description: "Remove duplicates" },
  { type: "template", label: "Template", category: "transform", icon: "LayoutTemplate", description: "Template rendering" },
  { type: "formatConvert", label: "Convert", category: "transform", icon: "ArrowLeftRight", description: "Format conversion" },
  // Flow Control
  { type: "loop", label: "Loop", category: "flow", icon: "Repeat", description: "Iterate over array items" },
  { type: "condition", label: "Condition", category: "flow", icon: "GitBranch", description: "Branch based on condition" },
  { type: "merge", label: "Merge", category: "flow", icon: "Merge", description: "Merge multiple inputs" },
  { type: "delay", label: "Delay", category: "flow", icon: "Hourglass", description: "Wait for a duration" },
  // Store
  { type: "saveToKb", label: "Save to KB", category: "store", icon: "BookOpen", description: "Save to knowledge base" },
  { type: "saveMarkdown", label: "Save Markdown", category: "store", icon: "FileDown", description: "Save as Markdown file" },
  { type: "export", label: "Export", category: "store", icon: "Upload", description: "Export to external" },
  // Notify
  { type: "slack", label: "Slack", category: "notify", icon: "MessageSquare", description: "Send Slack message" },
  { type: "telegram", label: "Telegram", category: "notify", icon: "Send", description: "Send Telegram message" },
  { type: "email", label: "Email", category: "notify", icon: "Mail", description: "Send email" },
  { type: "webhookNotify", label: "Webhook", category: "notify", icon: "Bell", description: "Call webhook" },
  { type: "notify", label: "Notify", category: "notify", icon: "BellRing", description: "Generic notification" },
];

interface WorkflowState {
  // Workflows
  workflows: WorkflowDef[];
  selectedWorkflowId: string | null;
  workflowsLoading: boolean;

  // Canvas
  nodes: Node[];
  edges: Edge[];
  selectedNodeId: string | null;
  nodeConfigOpen: boolean;

  // Palette (loaded from server)
  nodePalette: NodeTypeInfo[];
  serverNodeDefs: NodeDef[];

  // Execution
  logs: ExecutionLog[];
  activeExecutionId: string | null;
  executionTab: "all" | "running" | "completed" | "failed";

  // Actions: Workflows
  loadWorkflows: () => Promise<void>;
  createWorkflow: (name: string) => Promise<void>;
  selectWorkflow: (id: string) => Promise<void>;
  deleteWorkflow: (id: string) => Promise<void>;
  saveWorkflow: () => Promise<void>;

  // Actions: Palette
  loadPalette: () => Promise<void>;

  // Actions: Canvas
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  addNode: (type: string, position: { x: number; y: number }) => void;
  selectNode: (id: string | null) => void;
  deleteNode: (id: string) => void;
  deleteEdge: (id: string) => void;
  updateNodeConfig: (id: string, config: Record<string, unknown>) => void;
  setNodeConfigOpen: (open: boolean) => void;

  // Actions: Execution
  runWorkflow: () => Promise<void>;
  loadLogs: () => Promise<void>;
  setExecutionTab: (tab: "all" | "running" | "completed" | "failed") => void;
}

let nodeIdCounter = 0;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function debouncedSave(get: () => WorkflowState) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => get().saveWorkflow(), 500);
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  workflows: [],
  selectedWorkflowId: null,
  workflowsLoading: false,

  nodes: [],
  edges: [],
  selectedNodeId: null,
  nodeConfigOpen: false,

  nodePalette: NODE_PALETTE,
  serverNodeDefs: [],

  logs: [],
  activeExecutionId: null,
  executionTab: "all",

  // --- Palette ---
  loadPalette: async () => {
    try {
      const defs = await workflowApi.getPalette();
      const palette: NodeTypeInfo[] = defs.map((d) => ({
        type: d.type,
        label: d.label,
        category: d.category as NodeCategory,
        icon: d.icon,
        description: d.description,
      }));
      set({ serverNodeDefs: defs, nodePalette: palette });
    } catch {
      // Fall back to built-in palette
    }
  },

  // --- Workflows ---
  loadWorkflows: async () => {
    set({ workflowsLoading: true });
    try {
      const workflows = await workflowApi.listWorkflows();
      set({ workflows, workflowsLoading: false });
    } catch {
      set({ workflowsLoading: false });
    }
  },

  createWorkflow: async (name: string) => {
    try {
      const wf = await workflowApi.createWorkflow({ name });
      set((s) => ({
        workflows: [wf, ...s.workflows],
        selectedWorkflowId: wf.id,
        nodes: [],
        edges: [],
      }));
    } catch {
      // Fallback local
      const id = `wf-${Date.now()}`;
      const now = new Date().toISOString();
      const wf: WorkflowDef = {
        id, name, description: "",
        nodes: [], edges: [],
        cronExpression: "", enabled: false,
        createdAt: now, updatedAt: now,
      };
      set((s) => ({
        workflows: [wf, ...s.workflows],
        selectedWorkflowId: id,
        nodes: [],
        edges: [],
      }));
    }
  },

  selectWorkflow: async (id: string) => {
    set({ selectedWorkflowId: id });
    try {
      const wf = await workflowApi.getWorkflow(id);
      set({
        nodes: apiNodesToCanvas(wf.nodes),
        edges: apiEdgesToCanvas(wf.edges),
      });
    } catch {
      const wf = get().workflows.find((w) => w.id === id);
      if (wf) {
        set({
          nodes: apiNodesToCanvas(wf.nodes),
          edges: apiEdgesToCanvas(wf.edges),
        });
      }
    }
  },

  deleteWorkflow: async (id: string) => {
    try {
      await workflowApi.deleteWorkflow(id);
    } catch {
      // Continue with local removal
    }
    set((s) => ({
      workflows: s.workflows.filter((w) => w.id !== id),
      selectedWorkflowId: s.selectedWorkflowId === id ? null : s.selectedWorkflowId,
      nodes: s.selectedWorkflowId === id ? [] : s.nodes,
      edges: s.selectedWorkflowId === id ? [] : s.edges,
    }));
  },

  saveWorkflow: async () => {
    const { selectedWorkflowId, nodes, edges } = get();
    if (!selectedWorkflowId) return;
    const apiNodes = canvasNodesToApi(nodes);
    const apiEdges = canvasEdgesToApi(edges);
    try {
      await workflowApi.updateWorkflow(selectedWorkflowId, {
        nodes: apiNodes,
        edges: apiEdges,
      });
    } catch {
      // Silently fail — nodes/edges are in Zustand state
    }
  },

  // --- Canvas ---
  setNodes: (nodes: Node[]) => {
    set({ nodes });
    debouncedSave(get);
  },
  setEdges: (edges: Edge[]) => {
    set({ edges });
    debouncedSave(get);
  },

  addNode: (type: string, position: { x: number; y: number }) => {
    const info = NODE_PALETTE.find((n) => n.type === type);
    if (!info) return;
    const id = `node-${++nodeIdCounter}-${Date.now()}`;
    const newNode: Node = {
      id,
      type: "default",
      position,
      data: { label: info.label, type, config: {} },
    };
    set((s) => ({
      nodes: [...s.nodes, newNode],
    }));
    // Auto-save after adding node
    setTimeout(() => get().saveWorkflow(), 100);
  },

  selectNode: (id: string | null) => set({ selectedNodeId: id, nodeConfigOpen: id !== null }),

  deleteNode: (id: string) => {
    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== id),
      edges: s.edges.filter((e) => e.source !== id && e.target !== id),
      selectedNodeId: s.selectedNodeId === id ? null : s.selectedNodeId,
      nodeConfigOpen: s.selectedNodeId === id ? false : s.nodeConfigOpen,
    }));
    debouncedSave(get);
  },

  deleteEdge: (id: string) => {
    set((s) => ({
      edges: s.edges.filter((e) => e.id !== id),
    }));
    debouncedSave(get);
  },

  updateNodeConfig: (id: string, config: Record<string, unknown>) => {
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, config } } : n,
      ),
    }));
    debouncedSave(get);
  },

  setNodeConfigOpen: (open: boolean) => set({ nodeConfigOpen: open }),

  // --- Execution ---
  runWorkflow: async () => {
    const { selectedWorkflowId, logs } = get();
    if (!selectedWorkflowId) return;

    // Save first
    await get().saveWorkflow();

    const id = `exec-${Date.now()}`;
    const log: ExecutionLog = {
      id,
      workflowId: selectedWorkflowId,
      status: "running",
      startedAt: new Date().toISOString(),
      logs: "[INFO] Starting workflow execution...\n",
      nodeResults: "{}",
    };
    set({ logs: [log, ...logs], activeExecutionId: id });

    try {
      const record = await workflowApi.runWorkflow(selectedWorkflowId);
      set((s) => ({
        logs: s.logs.map((l) =>
          l.id === id
            ? {
                ...l,
                status: record.status as "success" | "failed",
                finishedAt: record.finishedAt,
                logs: record.logs,
                nodeResults: record.nodeResults,
              }
            : l,
        ),
        activeExecutionId: null,
      }));
    } catch {
      set((s) => ({
        logs: s.logs.map((l) =>
          l.id === id
            ? { ...l, status: "failed", finishedAt: new Date().toISOString(), logs: l.logs + "[ERROR] Execution failed\n" }
            : l,
        ),
        activeExecutionId: null,
      }));
    }
  },

  loadLogs: async () => {
    const { selectedWorkflowId } = get();
    if (!selectedWorkflowId) return;
    try {
      const records = await workflowApi.listExecutions(selectedWorkflowId);
      set({
        logs: records.map((r) => ({
          id: r.id,
          workflowId: r.workflowId,
          status: r.status as "running" | "success" | "failed",
          startedAt: r.startedAt,
          finishedAt: r.finishedAt,
          logs: r.logs,
          nodeResults: r.nodeResults,
        })),
      });
    } catch {
      // Keep existing logs
    }
  },

  setExecutionTab: (tab: "all" | "running" | "completed" | "failed") =>
    set({ executionTab: tab }),
}));
