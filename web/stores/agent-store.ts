import { create } from "zustand";
import { agentApi, type AgentProfile, type InstructionFile, type AgentMemory, type McpConfig, type Skill } from "@/lib/api";

interface AgentState {
  // Agent list
  agents: AgentProfile[];
  agentsLoading: boolean;
  selectedAgent: AgentProfile | null;

  // Detail tabs
  instructions: InstructionFile[];
  skills: Skill[];
  memories: AgentMemory[];
  mcpConfig: McpConfig | null;
  detailLoading: boolean;

  // Dialogs
  createDialogOpen: boolean;

  // Actions: List
  loadAgents: () => Promise<void>;
  selectAgent: (id: string | null) => void;
  setCreateDialogOpen: (open: boolean) => void;

  // Actions: CRUD
  createAgent: (data: Partial<AgentProfile>) => Promise<AgentProfile>;
  updateAgent: (id: string, data: Record<string, unknown>) => Promise<void>;
  updateStatus: (id: string, status: string) => Promise<void>;
  deleteAgent: (id: string) => Promise<void>;

  // Actions: Detail
  loadInstructions: () => Promise<void>;
  loadSkills: () => Promise<void>;
  loadMemory: (layer?: string) => Promise<void>;
  loadMcpConfig: () => Promise<void>;
}

export const useAgentStore = create<AgentState>((set, get) => ({
  agents: [],
  agentsLoading: false,
  selectedAgent: null,
  instructions: [],
  skills: [],
  memories: [],
  mcpConfig: null,
  detailLoading: false,
  createDialogOpen: false,

  // --- List ---
  loadAgents: async () => {
    set({ agentsLoading: true });
    try {
      const agents = await agentApi.listAgents();
      set({ agents, agentsLoading: false });
    } catch {
      set({ agentsLoading: false });
    }
  },

  selectAgent: async (id: string | null) => {
    if (!id) {
      set({ selectedAgent: null, instructions: [], skills: [], memories: [], mcpConfig: null });
      return;
    }
    set({ detailLoading: true });
    try {
      const agent = await agentApi.getAgent(id);
      set({ selectedAgent: agent, detailLoading: false });
    } catch {
      set({ detailLoading: false });
    }
  },

  setCreateDialogOpen: (open: boolean) => set({ createDialogOpen: open }),

  // --- CRUD ---
  createAgent: async (data) => {
    const agent = await agentApi.createAgent(data);
    set((s) => ({ agents: [...s.agents, agent] }));
    return agent;
  },

  updateAgent: async (id, data) => {
    const updated = await agentApi.updateAgent(id, data);
    set((s) => ({
      agents: s.agents.map((a) => (a.id === id ? updated : a)),
      selectedAgent: s.selectedAgent?.id === id ? updated : s.selectedAgent,
    }));
  },

  updateStatus: async (id, status) => {
    const updated = await agentApi.updateStatus(id, status);
    set((s) => ({
      agents: s.agents.map((a) => (a.id === id ? updated : a)),
      selectedAgent: s.selectedAgent?.id === id ? updated : s.selectedAgent,
    }));
  },

  deleteAgent: async (id) => {
    await agentApi.deleteAgent(id);
    set((s) => ({
      agents: s.agents.filter((a) => a.id !== id),
      selectedAgent: s.selectedAgent?.id === id ? null : s.selectedAgent,
    }));
  },

  // --- Detail ---
  loadInstructions: async () => {
    const { selectedAgent } = get();
    if (!selectedAgent) return;
    try {
      const instructions = await agentApi.listInstructions(selectedAgent.id);
      set({ instructions });
    } catch { /* ignore */ }
  },

  loadSkills: async () => {
    const { selectedAgent } = get();
    if (!selectedAgent) return;
    try {
      const skills = await agentApi.getAgentSkills(selectedAgent.id);
      set({ skills });
    } catch { /* ignore */ }
  },

  loadMemory: async (layer?: string) => {
    const { selectedAgent } = get();
    if (!selectedAgent) return;
    try {
      const memories = await agentApi.listMemory(selectedAgent.id, layer);
      set({ memories });
    } catch { /* ignore */ }
  },

  loadMcpConfig: async () => {
    const { selectedAgent } = get();
    if (!selectedAgent) return;
    try {
      const mcpConfig = await agentApi.getMcpConfig(selectedAgent.id);
      set({ mcpConfig });
    } catch { /* ignore */ }
  },
}));
