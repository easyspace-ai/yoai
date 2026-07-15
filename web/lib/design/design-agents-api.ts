async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export type DesignAgentProfile = {
  id: string;
  name: string;
  icon?: string;
  role?: string;
  agent_id?: string;
  agent_display_name?: string;
  skill_ids?: string;
  desired_skills?: string;
  custom_prompt?: string;
  workspace_id?: string;
};

export type DesignAgentPatch = Partial<
  Pick<DesignAgentProfile, "name" | "icon" | "skill_ids" | "desired_skills" | "custom_prompt">
>;

const BASE = "/design";

export function parseJsonStringArray(value?: string): string[] {
  if (!value?.trim()) return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string");
  } catch {
    return [];
  }
}

export function stringifyJsonStringArray(values: string[]): string {
  return JSON.stringify(values);
}

export async function listDesignAgents(workspaceId: string) {
  return request<{ agents: DesignAgentProfile[] }>(
    `${BASE}/workspaces/${encodeURIComponent(workspaceId)}/agents`,
  );
}

export async function getDesignAgent(agentId: string) {
  return request<{ agent: DesignAgentProfile }>(
    `${BASE}/agents/${encodeURIComponent(agentId)}`,
  );
}

export async function patchDesignAgent(agentId: string, body: DesignAgentPatch) {
  return request<{ agent: DesignAgentProfile }>(
    `${BASE}/agents/${encodeURIComponent(agentId)}`,
    { method: "PATCH", body: JSON.stringify(body) },
  );
}
