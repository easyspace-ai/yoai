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

function enc(s: string) {
  return encodeURIComponent(s);
}

// ---- Types ----

export type DesignDataColumn = {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  default?: string;
};

export type DesignDataIndex = {
  name: string;
  columns: string[];
  unique: boolean;
};

export type DesignDataTableSchema = {
  name: string;
  columns: DesignDataColumn[];
  indexes: DesignDataIndex[];
  rowCount: number;
  policies?: string[];
  rlsEnabled?: boolean;
};

export type DesignDataSchema = {
  tables: DesignDataTableSchema[];
};

export type DesignDataQueryResult = {
  rows: Record<string, unknown>[];
  rowCount: number;
  fields: string[];
  truncated: boolean;
};

export type DesignDataMigration = {
  migration_id: string;
  sql_hash: string;
};

export type DesignJobDefinition = {
  id: string;
  description?: string;
  steps?: { type: string; config?: Record<string, unknown> }[];
};

export type DesignRoutineDefinition = {
  id: string;
  cron?: string;
  job_id?: string;
  enable?: boolean;
};

export type DesignJobRunResult = {
  success: boolean;
  job_id: string;
  message?: string;
};

// ---- Path helpers ----

function dataPath(projectId: string, workspaceId: string, suffix: string) {
  return `/design/projects/${enc(projectId)}/data/${suffix}?workspace_id=${enc(workspaceId)}`;
}

function projectPath(projectId: string, workspaceId: string, suffix: string) {
  return `/design/projects/${enc(projectId)}/${suffix}?workspace_id=${enc(workspaceId)}`;
}

// ---- API functions ----

/** Fetch database schema (tables, columns, indexes, row counts). */
export function fetchDesignDataSchema(projectId: string, workspaceId: string) {
  return request<DesignDataSchema>(dataPath(projectId, workspaceId, "schema"));
}

/** Execute a read-only SQL query against the project database. */
export function queryDesignData(
  projectId: string,
  workspaceId: string,
  sql: string,
) {
  return request<DesignDataQueryResult>(dataPath(projectId, workspaceId, "query"), {
    method: "POST",
    body: JSON.stringify({ sql }),
  });
}

/** List applied migration records. */
export function fetchDesignDataMigrations(projectId: string, workspaceId: string) {
  return request<{ migrations: DesignDataMigration[] }>(
    dataPath(projectId, workspaceId, "migrations"),
  );
}

/** List job definitions from data/jobs/. */
export function fetchDesignJobs(projectId: string, workspaceId: string) {
  return request<{ jobs: DesignJobDefinition[] }>(
    projectPath(projectId, workspaceId, "jobs"),
  );
}

/** List routine definitions from data/routines/. */
export function fetchDesignRoutines(projectId: string, workspaceId: string) {
  return request<{ routines: DesignRoutineDefinition[] }>(
    projectPath(projectId, workspaceId, "routines"),
  );
}

/** Trigger a job run. */
export function runDesignJob(
  projectId: string,
  workspaceId: string,
  jobId: string,
) {
  return request<DesignJobRunResult>(
    `/design/projects/${enc(projectId)}/jobs/${enc(jobId)}/run?workspace_id=${enc(workspaceId)}`,
    { method: "POST" },
  );
}

/** Relative path to a job YAML file under the project root. */
export function designJobYamlPath(jobId: string): string {
  return `data/jobs/${jobId}.yaml`;
}

/** Build a safe read query for browsing table rows. */
export function designTableBrowseSql(tableName: string, limit = 100): string {
  const escaped = tableName.replace(/"/g, '""');
  return `SELECT * FROM "${escaped}" LIMIT ${limit}`;
}
