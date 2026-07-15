"use client";

import { memo, useCallback, useEffect, useState } from "react";
import { IconExternalLink, IconFolder, IconLoader, IconPlayerPlay, IconRefresh } from "@tabler/icons-react";
import { Badge } from "@workbench/ui/badge";
import { Button } from "@workbench/ui/button";
import { useDesignProjectAdapter } from "@/hooks/design/use-design-project-adapter";
import {
  designJobYamlPath,
  fetchDesignJobs,
  fetchDesignRoutines,
  runDesignJob,
  type DesignJobDefinition,
  type DesignRoutineDefinition,
} from "@/lib/design/data-client";

type JobRunStatus = {
  state: "idle" | "running" | "success" | "error";
  message?: string;
  at?: string;
};

function useDesignJobsState(projectId: string, workspaceId: string) {
  const [jobs, setJobs] = useState<DesignJobDefinition[]>([]);
  const [routines, setRoutines] = useState<DesignRoutineDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runStatusById, setRunStatusById] = useState<Record<string, JobRunStatus>>({});
  const [runningJobId, setRunningJobId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const [jobsResponse, routinesResponse] = await Promise.all([
        fetchDesignJobs(projectId, workspaceId),
        fetchDesignRoutines(projectId, workspaceId),
      ]);
      setJobs(jobsResponse.jobs ?? []);
      setRoutines(routinesResponse.routines ?? []);
    } catch (err) {
      setJobs([]);
      setRoutines([]);
      setError(err instanceof Error ? err.message : "Failed to load jobs");
    } finally {
      setLoading(false);
    }
  }, [projectId, workspaceId]);

  useEffect(() => {
    void load();
  }, [load]);

  const runJob = useCallback(
    async (jobId: string) => {
      if (!projectId || !workspaceId) return;
      setRunningJobId(jobId);
      setRunStatusById((current) => ({
        ...current,
        [jobId]: { state: "running" },
      }));
      try {
        const result = await runDesignJob(projectId, workspaceId, jobId);
        setRunStatusById((current) => ({
          ...current,
          [jobId]: {
            state: "success",
            message: result.message ?? "Completed",
            at: new Date().toISOString(),
          },
        }));
      } catch (err) {
        setRunStatusById((current) => ({
          ...current,
          [jobId]: {
            state: "error",
            message: err instanceof Error ? err.message : "Run failed",
            at: new Date().toISOString(),
          },
        }));
      } finally {
        setRunningJobId(null);
      }
    },
    [projectId, workspaceId],
  );

  return {
    jobs,
    routines,
    loading,
    error,
    load,
    runJob,
    runningJobId,
    runStatusById,
  };
}

function formatRunStatus(status: JobRunStatus | undefined): string {
  if (!status || status.state === "idle") return "Never run";
  if (status.state === "running") return "Running…";
  if (status.state === "success") return status.message ?? "Success";
  return status.message ?? "Error";
}

function JobsTable({
  jobs,
  runningJobId,
  runStatusById,
  onRun,
  onOpenYaml,
}: {
  jobs: DesignJobDefinition[];
  runningJobId: string | null;
  runStatusById: Record<string, JobRunStatus>;
  onRun: (jobId: string) => void;
  onOpenYaml: (jobId: string) => void;
}) {
  if (jobs.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-xs text-muted-foreground">
        <IconFolder className="h-6 w-6" />
        <p className="text-center">No jobs defined yet.</p>
        <p className="text-center font-mono text-[10px]">data/jobs/*.yaml</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full">
        <thead className="sticky top-0 bg-card">
          <tr className="border-b border-border">
            <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">Job</th>
            <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
              Last run
            </th>
            <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => {
            const isRunning = runningJobId === job.id;
            const status = runStatusById[job.id];
            return (
              <tr key={job.id} className="border-b border-border/50">
                <td className="px-3 py-2 align-top">
                  <div className="flex flex-col gap-0.5">
                    <button
                      type="button"
                      className="text-left text-xs font-medium hover:underline"
                      onClick={() => onOpenYaml(job.id)}
                      title={designJobYamlPath(job.id)}
                    >
                      {job.id}
                    </button>
                    {job.description ? (
                      <span className="text-[10px] text-muted-foreground">
                        {job.description}
                      </span>
                    ) : null}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {designJobYamlPath(job.id)}
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2 align-top text-xs text-muted-foreground">
                  {formatRunStatus(status)}
                </td>
                <td className="px-3 py-2 align-top text-right">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    disabled={isRunning}
                    onClick={() => void onRun(job.id)}
                  >
                    {isRunning ? (
                      <IconLoader className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <IconPlayerPlay className="mr-1 h-3 w-3" />
                    )}
                    Run
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function RoutinesTable({ routines }: { routines: DesignRoutineDefinition[] }) {
  if (routines.length === 0) {
    return (
      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        No routines defined.
      </p>
    );
  }

  return (
    <div className="border-t border-border">
      <div className="px-3 py-2 text-xs font-medium text-muted-foreground">Routines</div>
      <div className="max-h-[180px] overflow-auto">
        <table className="w-full">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-border">
              <th className="px-3 py-1.5 text-left text-xs font-medium text-muted-foreground">
                Routine
              </th>
              <th className="px-3 py-1.5 text-left text-xs font-medium text-muted-foreground">
                Cron
              </th>
              <th className="px-3 py-1.5 text-left text-xs font-medium text-muted-foreground">
                Job
              </th>
              <th className="px-3 py-1.5 text-left text-xs font-medium text-muted-foreground">
                Enabled
              </th>
            </tr>
          </thead>
          <tbody>
            {routines.map((routine) => (
              <tr key={routine.id} className="border-b border-border/50">
                <td className="px-3 py-1.5 text-xs font-medium">{routine.id}</td>
                <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground">
                  {routine.cron || "—"}
                </td>
                <td className="px-3 py-1.5 text-xs">{routine.job_id || "—"}</td>
                <td className="px-3 py-1.5">
                  <Badge
                    variant={routine.enable ? "default" : "outline"}
                    className="text-[10px]"
                  >
                    {routine.enable ? "Enabled" : "Disabled"}
                  </Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Jobs and scheduled routines from data/jobs and data/routines. */
export const DesignDataJobsTab = memo(function DesignDataJobsTab() {
  const { projectId, workspaceId, openFileByPath } = useDesignProjectAdapter();
  const state = useDesignJobsState(projectId, workspaceId);

  const openJobYaml = useCallback(
    (jobId: string) => {
      void openFileByPath(designJobYamlPath(jobId));
    },
    [openFileByPath],
  );

  if (state.loading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
        <IconLoader className="h-3.5 w-3.5 animate-spin" />
        Loading jobs…
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-xs text-destructive">
        {state.error}
        <Button size="sm" variant="outline" onClick={() => void state.load()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">
            Define data ingestion and transformation pipelines in YAML.
          </p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">data/jobs/</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={state.jobs.length === 0}
            onClick={() => {
              const first = state.jobs[0];
              if (first) void openFileByPath(designJobYamlPath(first.id));
            }}
            title="Open folder"
          >
            <IconExternalLink className="mr-1 h-3 w-3" />
            Open folder
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            title="Refresh"
            onClick={() => void state.load()}
          >
            <IconRefresh className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <JobsTable
          jobs={state.jobs}
          runningJobId={state.runningJobId}
          runStatusById={state.runStatusById}
          onRun={state.runJob}
          onOpenYaml={openJobYaml}
        />
      </div>
      <RoutinesTable routines={state.routines} />
      <p className="shrink-0 border-t border-border px-3 py-2 text-[10px] text-muted-foreground">
        Jobs can also be triggered via webhook (coming soon).
      </p>
    </div>
  );
});
