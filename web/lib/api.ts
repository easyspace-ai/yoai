const BASE_URL = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

// --- Workspace (local directory browsing) ---

export interface WsFileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  size?: number;
}

export const workspaceApi = {
  open: (path: string) =>
    request<{ path: string; status: string }>("/workspace/open", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),

  getInfo: () =>
    request<{ path: string; name: string; open: boolean }>("/workspace"),

  tree: (relPath: string = "") =>
    request<WsFileTreeNode[]>(`/workspace/tree?path=${encodeURIComponent(relPath)}`),

  getFile: (relPath: string) =>
    request<{ content: string; path: string }>(
      `/workspace/file?path=${encodeURIComponent(relPath)}`,
    ),

  saveFile: (relPath: string, content: string) =>
    request<{ status: string }>(
      `/workspace/file?path=${encodeURIComponent(relPath)}`,
      {
        method: "PUT",
        body: JSON.stringify({ content }),
      },
    ),

  deleteFile: (relPath: string) =>
    request<{ status: string }>(
      `/workspace/file?path=${encodeURIComponent(relPath)}`,
      { method: "DELETE" },
    ),

  createFile: (relPath: string) =>
    request<{ status: string; path: string }>(
      `/workspace/file?path=${encodeURIComponent(relPath)}`,
      { method: "POST" },
    ),

  renameFile: (oldPath: string, newPath: string) =>
    request<{ status: string }>("/workspace/rename", {
      method: "POST",
      body: JSON.stringify({ oldPath, newPath }),
    }),

  search: (q: string) =>
    request<string[]>(`/workspace/search?q=${encodeURIComponent(q)}`),
};

// --- Knowledge Base (legacy vaults) ---

export interface Vault {
  id: string;
  name: string;
  path: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileInfo {
  path: string;
  name: string;
  isDir: boolean;
  size: number;
  modified: string;
}

export interface FileContent {
  content: string;
  path: string;
}

export const kbApi = {
  listVaults: () => request<Vault[]>("/kb/vaults"),

  createVault: (name: string) =>
    request<Vault>("/kb/vaults", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),

  listFiles: (vaultId: string, filePath = "") =>
    request<FileInfo[]>(
      `/kb/vaults/${vaultId}/files${filePath ? "/" + filePath : ""}`,
    ),

  getFile: (vaultId: string, filePath: string) =>
    request<FileContent>(`/kb/vaults/${vaultId}/files/${filePath}`),

  saveFile: (vaultId: string, filePath: string, content: string) =>
    request<{ status: string }>(`/kb/vaults/${vaultId}/files/${filePath}`, {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),

  deleteFile: (vaultId: string, filePath: string) =>
    request<{ status: string }>(`/kb/vaults/${vaultId}/files/${filePath}`, {
      method: "DELETE",
    }),

  search: (vaultId: string, q: string) =>
    request<{ query: string; note: string }>(`/kb/vaults/${vaultId}/search?q=${encodeURIComponent(q)}`),
};

// --- Feed ---

export interface FeedSource {
  id: string;
  title: string;
  url: string;
  folder: string;
  fetchInterval: number;
  lastFetchedAt: string;
  unreadCount?: number;
}

export interface FeedArticle {
  id: string;
  sourceId: string;
  title: string;
  url: string;
  summary: string;
  content: string;
  author: string;
  publishedAt: string;
  pubTs?: number;
  isRead: boolean;
  isStarred: boolean;
  starredAt?: number;
  audioUrl?: string;
  audioDuration?: string;
  contentUpdatedAt?: number;
}

export const feedApi = {
  listSources: () => request<FeedSource[]>("/feed/sources"),

  addSource: (url: string, folder?: string) =>
    request<FeedSource>("/feed/sources", {
      method: "POST",
      body: JSON.stringify({ url, folder }),
    }),

  renameSource: (id: string, title: string) =>
    request<{ status: string }>(`/feed/sources/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }),

  refreshSource: (id: string) =>
    request<{ status: string; new_articles: number }>(
      `/feed/sources/${id}/refresh`,
      { method: "POST" },
    ),

  deleteSource: (id: string) =>
    request<{ status: string }>(`/feed/sources/${id}`, { method: "DELETE" }),

  importOPML: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return fetch(`${BASE_URL}/feed/sources/import-opml`, {
      method: "POST",
      body: formData,
    }).then((res) => res.json()) as Promise<{
      imported: number;
      failed: number;
      total: number;
      errors?: string[];
    }>;
  },

  listArticles: (sourceId?: string, filter?: string) => {
    if (sourceId) {
      return request<FeedArticle[]>(`/feed/sources/${sourceId}/articles`);
    }
    const params = new URLSearchParams();
    if (filter) params.set("filter", filter);
    return request<FeedArticle[]>(`/feed/articles?${params}`);
  },

  markRead: (id: string) =>
    request<{ status: string }>(`/feed/articles/${id}/read`, { method: "PUT" }),

  toggleStar: (id: string) =>
    request<{ status: string }>(`/feed/articles/${id}/star`, { method: "PUT" }),

  fetchContent: (url: string) =>
    request<{ content: string; title?: string }>(
      `/feed/fetch-content?url=${encodeURIComponent(url)}`,
    ),

  searchArticles: (query: string, scope?: string) => {
    const params = new URLSearchParams();
    params.set("q", query);
    if (scope) params.set("scope", scope);
    return request<FeedArticle[]>(`/feed/articles/search?${params}`);
  },

  getFaviconUrl: (domain: string) => `${BASE_URL}/feed/favicon?domain=${encodeURIComponent(domain)}`,

  getSettings: () => request<Record<string, string>>("/feed/settings"),

  updateSettings: (settings: Record<string, string>) =>
    request<{ status: string }>("/feed/settings", {
      method: "PATCH",
      body: JSON.stringify(settings),
    }),
};

// --- Writing ---

export interface WritingTemplate {
  id: string;
  name: string;
  description: string;
  prompt: string;
}

export interface Document {
  id: string;
  title: string;
  content: string;
  templateId: string;
  createdAt: string;
  updatedAt: string;
}

export const writingApi = {
  listTemplates: () => request<WritingTemplate[]>("/writing/templates"),

  generate: (templateId: string, prompt: string) =>
    request<{ content: string }>("/writing/generate", {
      method: "POST",
      body: JSON.stringify({ templateId, prompt }),
    }),

  listDocuments: () => request<Document[]>("/writing/documents"),

  getDocument: (id: string) => request<Document>(`/writing/documents/${id}`),

  saveDocument: (id: string, title: string, content: string) =>
    request<{ status: string }>(`/writing/documents/${id}`, {
      method: "PUT",
      body: JSON.stringify({ title, content }),
    }),
};

// --- Agents ---

export interface AgentProfile {
  id: string;
  name: string;
  agent_id: string;
  agent_display_name: string;
  role: string;
  icon: string;
  reports_to: string;
  model: string;
  mode: string;
  billing_type: string;
  auto_approve: boolean;
  cli_passthrough: boolean;
  permissions: Record<string, unknown>;
  settings: Record<string, unknown>;
  max_concurrent_sessions: number;
  cooldown_sec: number;
  skip_idle_runs: boolean;
  failure_threshold: number | null;
  consecutive_failures: number;
  budget_monthly_cents: number;
  status: string;
  pause_reason: string;
  last_run_finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InstructionFile {
  id: string;
  agent_profile_id: string;
  filename: string;
  content: string;
  is_entry: boolean;
}

export interface AgentMemory {
  id: string;
  agent_profile_id: string;
  layer: string;
  key: string;
  content: string;
  metadata: string;
  created_at: string;
  updated_at: string;
}

export interface McpConfig {
  id: string;
  profile_id: string;
  enabled: boolean;
  servers: Record<string, unknown>;
  meta: Record<string, unknown>;
}

export interface Skill {
  id: string;
  slug: string;
  name: string;
  description: string;
  content: string;
  is_system: boolean;
  created_at: string;
}

export const agentApi = {
  listAgents: (role?: string, status?: string) => {
    const params = new URLSearchParams();
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    return request<AgentProfile[]>(`/agents?${params}`);
  },

  getAgent: (id: string) => request<AgentProfile>(`/agents/${id}`),

  createAgent: (data: Partial<AgentProfile>) =>
    request<AgentProfile>("/agents", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateAgent: (id: string, data: Record<string, unknown>) =>
    request<AgentProfile>(`/agents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  updateStatus: (id: string, status: string, pauseReason?: string) =>
    request<AgentProfile>(`/agents/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, pause_reason: pauseReason }),
    }),

  deleteAgent: (id: string) =>
    request<{ status: string }>(`/agents/${id}`, { method: "DELETE" }),

  listInstructions: (id: string) =>
    request<InstructionFile[]>(`/agents/${id}/instructions`),

  getInstruction: (id: string, filename: string) =>
    request<InstructionFile>(`/agents/${id}/instructions/${filename}`),

  upsertInstruction: (id: string, filename: string, content: string) =>
    request<{ status: string }>(`/agents/${id}/instructions/${filename}`, {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),

  deleteInstruction: (id: string, filename: string) =>
    request<{ status: string }>(`/agents/${id}/instructions/${filename}`, {
      method: "DELETE",
    }),

  getAgentSkills: (id: string) => request<Skill[]>(`/agents/${id}/skills`),

  bindSkills: (id: string, skillIds: string[]) =>
    request<{ status: string }>(`/agents/${id}/skills`, {
      method: "PUT",
      body: JSON.stringify({ skill_ids: skillIds }),
    }),

  listMemory: (id: string, layer?: string) => {
    const params = new URLSearchParams();
    if (layer) params.set("layer", layer);
    return request<AgentMemory[]>(`/agents/${id}/memory?${params}`);
  },

  upsertMemory: (id: string, data: { layer: string; key: string; content: string; metadata?: string }) =>
    request<{ status: string }>(`/agents/${id}/memory`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deleteMemory: (id: string, entryId: string) =>
    request<{ status: string }>(`/agents/${id}/memory/${entryId}`, {
      method: "DELETE",
    }),

  getMcpConfig: (id: string) => request<McpConfig>(`/agents/${id}/mcp`),

  upsertMcpConfig: (id: string, data: { enabled: boolean; servers: Record<string, unknown>; meta?: Record<string, unknown> }) =>
    request<{ status: string }>(`/agents/${id}/mcp`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
};

// --- Sessions (Chat) ---

export interface Session {
  id: string;
  title: string;
  agent_id: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  role: string;
  content: string;
  metadata: string;
  created_at: string;
}

export const sessionApi = {
  listSessions: (status?: string, agentId?: string) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (agentId) params.set("agent_id", agentId);
    return request<Session[]>(`/sessions?${params}`);
  },

  getSession: (id: string) => request<Session>(`/sessions/${id}`),

  createSession: (data: { title?: string; agent_id: string }) =>
    request<Session>("/sessions", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateSession: (id: string, data: { title?: string; status?: string }) =>
    request<Session>(`/sessions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteSession: (id: string) =>
    request<{ status: string }>(`/sessions/${id}`, { method: "DELETE" }),

  listMessages: (id: string) => request<ChatMessage[]>(`/sessions/${id}/messages`),

  sendMessage: (id: string, content: string, agentConfig?: {
    api_key?: string;
    model?: string;
    base_url?: string;
    thinking_level?: string;
  }) =>
    request<{ message: ChatMessage; session: Session }>(`/sessions/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({
        role: "user",
        content,
        ...agentConfig,
      }),
    }),

  abortMessage: (id: string) =>
    request<{ status: string }>(`/sessions/${id}/abort`, { method: "POST" }),

  /** Trigger context summarization to compress conversation history */
  compactSession: (id: string) =>
    request<{ status: string }>(`/sessions/${id}/compact`, { method: "POST" }),

  /** Respond to a permission request from the agent */
  respondToPermission: (id: string, data: { request_id: string; action: string }) =>
    request<{ status: string }>(`/sessions/${id}/permission`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  /** Send a proxy tool execution result back to the agent */
  sendToolResult: (id: string, data: { request_id: string; result?: unknown; error?: string }) =>
    request<{ status: string }>(`/sessions/${id}/tool-result`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  /** Build the SSE stream URL for a session */
  streamUrl: (id: string, params?: {
    model?: string;
    api_key?: string;
    base_url?: string;
    thinking_level?: string;
    cwd?: string;
    message?: string;
    token_economy_enabled?: boolean;
    token_economy_compress_descriptions?: boolean;
    token_economy_compress_results?: boolean;
    token_economy_concise_responses?: boolean;
  }) => {
    const sp = new URLSearchParams();
    if (params?.model) sp.set("model", params.model);
    if (params?.api_key) sp.set("api_key", params.api_key);
    if (params?.base_url) sp.set("base_url", params.base_url);
    if (params?.thinking_level) sp.set("thinking_level", params.thinking_level);
    if (params?.cwd) sp.set("cwd", params.cwd);
    if (params?.message) sp.set("message", params.message);
    if (params?.token_economy_enabled) sp.set("token_economy_enabled", "true");
    if (params?.token_economy_compress_descriptions !== undefined) sp.set("token_economy_compress_descriptions", params.token_economy_compress_descriptions ? "true" : "false");
    if (params?.token_economy_compress_results !== undefined) sp.set("token_economy_compress_results", params.token_economy_compress_results ? "true" : "false");
    if (params?.token_economy_concise_responses !== undefined) sp.set("token_economy_concise_responses", params.token_economy_concise_responses ? "true" : "false");
    const qs = sp.toString();
    return `${BASE_URL}/sessions/${id}/stream${qs ? "?" + qs : ""}`;
  },
};

// --- Design Workspace ---

export interface DesignTemplate {
  id: string;
  name: string;
  nameZh: string;
  description: string;
  descriptionZh: string;
  category: string;
  stack?: string;
  thumbnail?: string;
  features: string[];
  tags: string[];
}

export interface DesignProject {
  id: string;
  workspace_id: string;
  task_id?: string;
  name: string;
  kind: string;
  template: string;
  status: string;
  status_message?: string;
  project_path: string;
  preview_port: number;
  created_at: string;
  updated_at: string;
}

export interface DevServerStatus {
  running: boolean;
  healthy: boolean;
  port: number;
  exitError?: string;
  starting?: boolean;
}

export const designApi = {
  listTemplates: () =>
    request<{ templates: DesignTemplate[] }>("/design/templates"),

  listProjects: (workspaceId: string) =>
    request<{ projects: DesignProject[] }>(
      `/design/projects?workspace_id=${encodeURIComponent(workspaceId)}`,
    ),

  getProject: (id: string, workspaceId: string) =>
    request<DesignProject>(
      `/design/projects/${id}?workspace_id=${encodeURIComponent(workspaceId)}`,
    ),

  createProject: (data: {
    workspace_id: string;
    name: string;
    template?: string;
    kind?: string;
    prompt?: string;
  }) =>
    request<DesignProject>("/design/projects", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  deleteProject: (id: string, workspaceId: string) =>
    request<{ status: string }>(
      `/design/projects/${id}?workspace_id=${encodeURIComponent(workspaceId)}`,
      { method: "DELETE" },
    ),

  listProjectFiles: (id: string, workspaceId: string) =>
    request<{ files: string[] }>(
      `/design/projects/${id}/files?workspace_id=${encodeURIComponent(workspaceId)}`,
    ),

  readProjectFile: (id: string, workspaceId: string, filepath: string) =>
    request<{ content: string; path: string }>(
      `/design/projects/${id}/files/${encodeURIComponent(filepath)}?workspace_id=${encodeURIComponent(workspaceId)}`,
    ),

  writeProjectFile: (id: string, workspaceId: string, filepath: string, content: string) =>
    request<{ status: string }>(
      `/design/projects/${id}/files/${encodeURIComponent(filepath)}?workspace_id=${encodeURIComponent(workspaceId)}`,
      {
        method: "PUT",
        body: JSON.stringify({ content }),
      },
    ),

  devServerStatus: (id: string) =>
    request<DevServerStatus>(`/design/projects/${id}/dev-server`),

  startDevServer: (id: string, workspaceId: string) =>
    request<{ running: boolean; port: number; url: string }>(
      `/design/projects/${id}/dev-server/start?workspace_id=${encodeURIComponent(workspaceId)}`,
      { method: "POST" },
    ),

  stopDevServer: (id: string, workspaceId: string) =>
    request<{ status: string }>(
      `/design/projects/${id}/dev-server/stop?workspace_id=${encodeURIComponent(workspaceId)}`,
      { method: "POST" },
    ),

  restartDevServer: (id: string, workspaceId: string) =>
    request<{ status: string; port: number }>(
      `/design/projects/${id}/dev-server/restart?workspace_id=${encodeURIComponent(workspaceId)}`,
      { method: "POST" },
    ),
};

export interface WorkflowNode {
  id: string;
  type: string;
  label: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  sourcePort?: string;
  target: string;
  targetPort?: string;
  label?: string;
  condition?: string;
}

export interface WorkflowDef {
  id: string;
  name: string;
  description: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  cronExpression: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PortDef {
  id: string;
  label: string;
  dataType: string;
}

export interface NodeDef {
  type: string;
  label: string;
  category: string;
  icon: string;
  description: string;
  inputPorts: PortDef[];
  outputPorts: PortDef[];
}

export interface NodeResult {
  nodeId: string;
  status: string;
  output: string;
  error?: string;
  durationMs: number;
}

export interface ExecutionRecord {
  id: string;
  workflowId: string;
  status: string;
  startedAt: string;
  finishedAt?: string;
  logs: string;
  nodeResults: string;
}

export const workflowApi = {
  getPalette: () => request<NodeDef[]>("/workflow/palette"),

  listWorkflows: () => request<WorkflowDef[]>("/workflow/workflows"),

  getWorkflow: (id: string) => request<WorkflowDef>(`/workflow/workflows/${id}`),

  createWorkflow: (data: { name: string; description?: string }) =>
    request<WorkflowDef>("/workflow/workflows", {
      method: "POST",
      body: JSON.stringify(data),
    }),

  updateWorkflow: (id: string, data: {
    name?: string;
    description?: string;
    nodes?: WorkflowNode[];
    edges?: WorkflowEdge[];
    cronExpression?: string;
    enabled?: boolean;
  }) =>
    request<WorkflowDef>(`/workflow/workflows/${id}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  deleteWorkflow: (id: string) =>
    request<{ status: string }>(`/workflow/workflows/${id}`, { method: "DELETE" }),

  runWorkflow: (id: string, input?: Record<string, unknown>) =>
    request<ExecutionRecord>(`/workflow/workflows/${id}/run`, {
      method: "POST",
      body: JSON.stringify({ input }),
    }),

  listExecutions: (id: string) =>
    request<ExecutionRecord[]>(`/workflow/workflows/${id}/executions`),

  getExecution: (workflowId: string, execId: string) =>
    request<ExecutionRecord>(`/workflow/workflows/${workflowId}/executions/${execId}`),
};

