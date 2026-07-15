const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export type DesignProject = {
  id: string;
  workspace_id: string;
  task_id?: string;
  name: string;
  kind: string;
  template: string;
  status: string;
  status_message?: string;
  project_path: string;
  preview_port?: number;
  created_at: string;
  updated_at: string;
};

export type DesignTemplate = {
  id: string;
  name: string;
  nameZh?: string;
  description?: string;
  descriptionZh?: string;
  category?: string;
  stack?: string;
  kind?: string;
  features?: string[];
  tags?: string[];
};

export type DesignOnboardingState = {
  complete: boolean;
  workspace_id?: string;
};

export type CompleteDesignOnboardingRequest = {
  workspace_name?: string;
  agent_profile_id?: string;
  executor_preference?: string;
};

export type CreateDesignProjectRequest = {
  name: string;
  templateId?: string;
  kind?: string;
  prompt?: string;
};

export type DesignFileContent = {
  path: string;
  content: string;
};

function enc(s: string) { return encodeURIComponent(s); }

export function designPreviewPath(projectId: string, workspaceId?: string): string {
  const base = `/design/projects/${enc(projectId)}/preview/`;
  if (!workspaceId) return base;
  return `${base}?workspace_id=${enc(workspaceId)}`;
}

export function designPreviewUrl(projectId: string, workspaceId?: string): string {
  return `${BASE}${designPreviewPath(projectId, workspaceId)}`;
}

export type DesignDevServerInfo = {
  running: boolean;
  healthy: boolean;
  port?: number;
  exitError?: string;
  starting?: boolean;
};

export type DesignDevServerStatus = {
  status: string;
  status_message?: string;
  devServer?: DesignDevServerInfo;
  preview?: string;
};

export function getDesignDevServerStatus(projectId: string, workspaceId: string) {
  return request<DesignDevServerStatus>(
    `/design/projects/${enc(projectId)}/dev-server?workspace_id=${enc(workspaceId)}`,
  );
}

export async function ensureDesignDevServer(projectId: string, workspaceId: string) {
  const status = await getDesignDevServerStatus(projectId, workspaceId);
  if (status.status === "running" && status.devServer?.healthy) {
    return status;
  }
  await restartDesignDevServer(projectId, workspaceId);
  return getDesignDevServerStatus(projectId, workspaceId);
}

export function listDesignProjects(workspaceId: string) {
  return request<{ projects: DesignProject[] }>(
    `/design/projects?workspace_id=${enc(workspaceId)}`,
  );
}

export function getDesignProject(projectId: string, workspaceId: string) {
  return request<DesignProject>(
    `/design/projects/${enc(projectId)}?workspace_id=${enc(workspaceId)}`,
  );
}

export function createDesignProject(workspaceId: string, payload: CreateDesignProjectRequest) {
  return request<DesignProject>(
    `/design/projects`,
    {
      method: "POST",
      body: JSON.stringify({
        workspace_id: workspaceId,
        name: payload.name,
        template: payload.templateId,
        kind: payload.kind,
        prompt: payload.prompt,
      }),
    },
  );
}

export function deleteDesignProject(projectId: string, workspaceId: string) {
  return request<void>(
    `/design/projects/${enc(projectId)}?workspace_id=${enc(workspaceId)}`,
    { method: "DELETE" },
  );
}

export function restartDesignDevServer(projectId: string, workspaceId: string) {
  return request<{ ok: boolean }>(
    `/design/projects/${enc(projectId)}/dev-server/restart?workspace_id=${enc(workspaceId)}`,
    { method: "POST" },
  );
}

export async function listDesignProjectFiles(projectId: string, workspaceId: string) {
  const res = await request<{ files: string[] }>(
    `/design/projects/${enc(projectId)}/files?workspace_id=${enc(workspaceId)}`,
  );
  return res.files ?? [];
}

export function readDesignProjectFile(projectId: string, workspaceId: string, filePath: string) {
  const pathSegments = filePath.split("/").map(enc).join("/");
  return request<DesignFileContent>(
    `/design/projects/${enc(projectId)}/files/${pathSegments}?workspace_id=${enc(workspaceId)}`,
  );
}

export function writeDesignProjectFile(
  projectId: string,
  workspaceId: string,
  filePath: string,
  content: string,
) {
  const pathSegments = filePath.split("/").map(enc).join("/");
  return request<{ path: string; ok: boolean }>(
    `/design/projects/${enc(projectId)}/files/${pathSegments}?workspace_id=${enc(workspaceId)}`,
    {
      method: "PUT",
      body: JSON.stringify({ content }),
    },
  );
}

export function listDesignTemplates() {
  return request<{ templates: DesignTemplate[] }>("/design/templates");
}

export function getDesignOnboardingState() {
  return request<DesignOnboardingState>("/design/onboarding-state");
}

export function completeDesignOnboarding(payload: CompleteDesignOnboardingRequest) {
  return request<DesignOnboardingState>("/design/onboarding/complete", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Visual Edit API types

export interface SourceLocation {
  file: string;
  line: number;
  col: number;
}

export interface DirectSaveRequest {
  sourceLocation: SourceLocation;
  changes: Array<
    | { type: "text"; oldText: string; newText: string }
    | { type: "style"; property: string; value: string }
  >;
}

export interface DirectSaveResult {
  success: boolean;
  file: string;
  applied: Array<{ type: string; property?: string; success: boolean; reason?: string }>;
  failedCount: number;
}

export function designDirectSave(
  projectId: string,
  workspaceId: string,
  payload: DirectSaveRequest,
) {
  return request<{ data: DirectSaveResult }>(
    `/design/projects/${enc(projectId)}/visual-edit/direct-save?workspace_id=${enc(workspaceId)}`,
    { method: "POST", body: JSON.stringify(payload) },
  ).then((r) => r.data);
}

export function designEnableSourceMapping(projectId: string, workspaceId: string) {
  return request<{ data: { success: boolean; preview: string } }>(
    `/design/projects/${enc(projectId)}/visual-edit/enable-source-mapping?workspace_id=${enc(workspaceId)}`,
    { method: "POST" },
  ).then((r) => r.data);
}

// Dashboard API

export type DashboardPanel = {
  id: string;
  title?: string;
  type: string;
  config?: Record<string, unknown>;
  query?: string;
  binding?: Record<string, unknown>;
  datasource?: string;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
};

export type DashboardSpec = {
  id?: string;
  title?: string;
  panels: DashboardPanel[];
  refresh?: string;
  refreshInterval?: number;
};

export function getDesignDashboard(projectId: string, workspaceId: string, name: string) {
  return request<DashboardSpec>(
    `/design/projects/${enc(projectId)}/dashboards/${enc(name)}?workspace_id=${enc(workspaceId)}`,
  );
}

export function putDesignDashboard(
  projectId: string,
  workspaceId: string,
  name: string,
  spec: DashboardSpec,
) {
  return request<DashboardSpec>(
    `/design/projects/${enc(projectId)}/dashboards/${enc(name)}?workspace_id=${enc(workspaceId)}`,
    {
      method: "PUT",
      body: JSON.stringify(spec),
    },
  );
}
