const BRIEF_KEY_PREFIX = "design-pending-brief:";

export function stashDesignProjectBrief(projectId: string, brief: string) {
  const trimmed = brief.trim();
  if (!trimmed || typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(`${BRIEF_KEY_PREFIX}${projectId}`, trimmed);
}

export function takeDesignProjectBrief(projectId: string): string | null {
  if (typeof sessionStorage === "undefined") return null;
  const key = `${BRIEF_KEY_PREFIX}${projectId}`;
  const value = sessionStorage.getItem(key);
  if (value) sessionStorage.removeItem(key);
  return value;
}
