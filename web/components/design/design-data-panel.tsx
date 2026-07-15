"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { IconDatabase, IconLoader, IconLoader2, IconPlayerPlay, IconRefresh } from "@tabler/icons-react";
import { Badge } from "@workbench/ui/badge";
import { Button } from "@workbench/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workbench/ui/tabs";
import { cn } from "@workbench/ui/utils";
import { useDesignProjectAdapter } from "@/hooks/design/use-design-project-adapter";
import { DesignDataJobsTab } from "@/components/design/design-data-jobs-tab";
import {
  designTableBrowseSql,
  fetchDesignDataMigrations,
  fetchDesignDataSchema,
  queryDesignData,
  type DesignDataMigration,
  type DesignDataQueryResult,
  type DesignDataSchema,
  type DesignDataTableSchema,
} from "@/lib/design/data-client";

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function DataResultsTable({ result }: { result: DesignDataQueryResult | null }) {
  if (!result) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Run a query or select a table to view rows.
      </div>
    );
  }

  if (result.fields.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        Query returned no columns.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col min-h-0">
      <div className="flex-1 min-h-0 overflow-auto">
        <table className="w-full">
          <thead className="sticky top-0 bg-card">
            <tr className="border-b border-border">
              {result.fields.map((field) => (
                <th
                  key={field}
                  className="whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-muted-foreground"
                >
                  {field}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={result.fields.length}
                  className="px-3 py-4 text-center text-xs text-muted-foreground"
                >
                  No rows.
                </td>
              </tr>
            ) : (
              result.rows.map((row, index) => (
                <tr key={index} className="border-b border-border/50 hover:bg-muted/30">
                  {result.fields.map((field) => (
                    <td
                      key={field}
                      className="max-w-[240px] truncate px-3 py-1.5 text-xs font-mono"
                    >
                      {formatCellValue(row[field])}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="shrink-0 border-t border-border px-3 py-2 text-xs text-muted-foreground">
        {result.rowCount} row{result.rowCount === 1 ? "" : "s"}
        {result.truncated ? " (truncated)" : ""}
      </div>
    </div>
  );
}

function SchemaTableList({
  tables,
  selectedTable,
  onSelect,
}: {
  tables: DesignDataTableSchema[];
  selectedTable: string | null;
  onSelect: (name: string) => void;
}) {
  if (tables.length === 0) {
    return (
      <p className="p-3 text-xs text-muted-foreground">
        No user tables in project database.
      </p>
    );
  }

  return (
    <div className="pb-2">
      {tables.map((table) => (
        <button
          key={table.name}
          type="button"
          className={cn(
            "flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-muted/60",
            selectedTable === table.name && "bg-muted",
          )}
          onClick={() => onSelect(table.name)}
        >
          <span className="truncate font-medium">{table.name}</span>
          <Badge variant="outline" className="shrink-0 text-[10px] font-normal">
            {table.rowCount}
          </Badge>
        </button>
      ))}
    </div>
  );
}

function MigrationsTable({ migrations }: { migrations: DesignDataMigration[] }) {
  if (migrations.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
        No applied migrations.
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto">
      <table className="w-full">
        <thead className="sticky top-0 bg-card">
          <tr className="border-b border-border">
            <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
              Migration
            </th>
            <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
              SQL hash
            </th>
          </tr>
        </thead>
        <tbody>
          {migrations.map((migration) => (
            <tr key={migration.migration_id} className="border-b border-border/50">
              <td className="px-3 py-1.5 text-xs font-medium">{migration.migration_id}</td>
              <td className="max-w-[300px] truncate px-3 py-1.5 font-mono text-xs text-muted-foreground">
                {migration.sql_hash}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useDesignDataState(projectId: string, workspaceId: string) {
  const [schema, setSchema] = useState<DesignDataSchema | null>(null);
  const [schemaLoading, setSchemaLoading] = useState(true);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [querySql, setQuerySql] = useState("SELECT 1");
  const [queryResult, setQueryResult] = useState<DesignDataQueryResult | null>(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [migrations, setMigrations] = useState<DesignDataMigration[]>([]);
  const [migrationsLoading, setMigrationsLoading] = useState(false);
  const [migrationsError, setMigrationsError] = useState<string | null>(null);

  const loadSchema = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    setSchemaLoading(true);
    setSchemaError(null);
    try {
      const next = await fetchDesignDataSchema(projectId, workspaceId);
      setSchema(next);
    } catch (err) {
      setSchema(null);
      setSchemaError(err instanceof Error ? err.message : "Failed to load schema");
    } finally {
      setSchemaLoading(false);
    }
  }, [projectId, workspaceId]);

  const runQuery = useCallback(
    async (sql: string) => {
      if (!projectId || !workspaceId) return;
      setQueryLoading(true);
      setQueryError(null);
      try {
        const result = await queryDesignData(projectId, workspaceId, sql);
        setQueryResult(result);
        setQuerySql(sql);
      } catch (err) {
        setQueryError(err instanceof Error ? err.message : "Query failed");
      } finally {
        setQueryLoading(false);
      }
    },
    [projectId, workspaceId],
  );

  const loadMigrations = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    setMigrationsLoading(true);
    setMigrationsError(null);
    try {
      const response = await fetchDesignDataMigrations(projectId, workspaceId);
      setMigrations(response.migrations ?? []);
    } catch (err) {
      setMigrations([]);
      setMigrationsError(err instanceof Error ? err.message : "Failed to load migrations");
    } finally {
      setMigrationsLoading(false);
    }
  }, [projectId, workspaceId]);

  useEffect(() => {
    void loadSchema();
  }, [loadSchema]);

  const browseTable = useCallback(
    (tableName: string) => {
      setSelectedTable(tableName);
      void runQuery(designTableBrowseSql(tableName));
    },
    [runQuery],
  );

  const tables = useMemo(() => schema?.tables ?? [], [schema]);

  return {
    schemaLoading,
    schemaError,
    tables,
    selectedTable,
    browseTable,
    loadSchema,
    querySql,
    setQuerySql,
    queryResult,
    queryLoading,
    queryError,
    runQuery,
    migrations,
    migrationsLoading,
    migrationsError,
    loadMigrations,
  };
}

function DesignDataBrowseTab({
  tables,
  selectedTable,
  onSelectTable,
  queryResult,
}: {
  tables: DesignDataTableSchema[];
  selectedTable: string | null;
  onSelectTable: (name: string) => void;
  queryResult: DesignDataQueryResult | null;
}) {
  return (
    <div className="grid h-full min-h-0 grid-cols-[180px_minmax(0,1fr)]">
      <div className="flex h-full min-h-0 flex-col border-r border-border bg-card">
        <div className="flex shrink-0 items-center border-b border-border px-2 py-1.5">
          <span className="text-xs text-muted-foreground">Tables</span>
        </div>
        <div className="flex-1 min-h-0 overflow-auto">
          <SchemaTableList
            tables={tables}
            selectedTable={selectedTable}
            onSelect={onSelectTable}
          />
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <DataResultsTable result={queryResult} />
      </div>
    </div>
  );
}

function DesignDataMigrationsTab({
  migrationsLoading,
  migrationsError,
  migrations,
  onRetry,
}: {
  migrationsLoading: boolean;
  migrationsError: string | null;
  migrations: DesignDataMigration[];
  onRetry: () => void;
}) {
  if (migrationsLoading) {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-xs text-muted-foreground">
        <IconLoader className="h-3.5 w-3.5 animate-spin" />
        Loading migrations…
      </div>
    );
  }

  if (migrationsError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-xs text-destructive">
        {migrationsError}
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  return <MigrationsTable migrations={migrations} />;
}

function DesignDataQueryTab({
  querySql,
  onQuerySqlChange,
  onRun,
  queryLoading,
  queryError,
  queryResult,
}: {
  querySql: string;
  onQuerySqlChange: (value: string) => void;
  onRun: () => void;
  queryLoading: boolean;
  queryError: string | null;
  queryResult: DesignDataQueryResult | null;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <form
        className="flex shrink-0 flex-col gap-2 border-b border-border p-3"
        onSubmit={(event) => {
          event.preventDefault();
          onRun();
        }}
      >
        <label htmlFor="design-data-sql" className="text-xs text-muted-foreground">
          SQL (SELECT only)
        </label>
        <textarea
          id="design-data-sql"
          value={querySql}
          onChange={(event) => onQuerySqlChange(event.target.value)}
          className="min-h-[88px] w-full resize-y rounded-md border border-input bg-background px-3 py-2 font-mono text-xs"
          spellCheck={false}
        />
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={queryLoading}>
            {queryLoading ? (
              <IconLoader className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <IconPlayerPlay className="mr-1.5 h-3.5 w-3.5" />
            )}
            Run query
          </Button>
          {queryError ? (
            <span className="text-xs text-destructive">{queryError}</span>
          ) : null}
        </div>
      </form>
      <div className="min-h-0 flex-1">
        <DataResultsTable result={queryResult} />
      </div>
    </div>
  );
}

/** Design workspace data panel — schema browse, SQL query, migrations. */
export const DesignDataPanel = memo(function DesignDataPanel() {
  const { projectId, workspaceId } = useDesignProjectAdapter();
  const state = useDesignDataState(projectId, workspaceId);

  if (state.schemaLoading || state.schemaError) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-card" data-testid="design-data-panel">
        <div className="flex h-full flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
          {state.schemaLoading ? (
            <>
              <IconLoader2 className="h-4 w-4 animate-spin" /> Loading database schema…
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 p-4 text-sm">
              <IconDatabase className="h-8 w-8 text-muted-foreground" />
              <p className="text-center text-muted-foreground">{state.schemaError}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void state.loadSchema()}
              >
                <IconRefresh className="mr-1.5 h-3.5 w-3.5" /> Retry
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card" data-testid="design-data-panel">
      <Tabs
        defaultValue="browse"
        className="flex h-full min-h-0 flex-col"
        onValueChange={(value) => {
          if (value === "migrations") void state.loadMigrations();
        }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-2">
          <TabsList className="h-8 bg-transparent p-0">
            <TabsTrigger value="browse" className="h-7 px-2 text-xs">
              Browse
            </TabsTrigger>
            <TabsTrigger value="query" className="h-7 px-2 text-xs">
              SQL
            </TabsTrigger>
            <TabsTrigger value="migrations" className="h-7 px-2 text-xs">
              Migrations
            </TabsTrigger>
            <TabsTrigger value="jobs" className="h-7 px-2 text-xs">
              Jobs
            </TabsTrigger>
          </TabsList>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 w-7 p-0"
            title="Refresh schema"
            onClick={() => void state.loadSchema()}
          >
            <IconRefresh className="h-3.5 w-3.5" />
          </Button>
        </div>
        <TabsContent value="browse" className="mt-0 min-h-0 flex-1">
          <DesignDataBrowseTab
            tables={state.tables}
            selectedTable={state.selectedTable}
            onSelectTable={state.browseTable}
            queryResult={state.queryResult}
          />
        </TabsContent>
        <TabsContent value="query" className="mt-0 min-h-0 flex-1">
          <DesignDataQueryTab
            querySql={state.querySql}
            onQuerySqlChange={state.setQuerySql}
            onRun={() => void state.runQuery(state.querySql)}
            queryLoading={state.queryLoading}
            queryError={state.queryError}
            queryResult={state.queryResult}
          />
        </TabsContent>
        <TabsContent value="migrations" className="mt-0 min-h-0 flex-1">
          <DesignDataMigrationsTab
            migrationsLoading={state.migrationsLoading}
            migrationsError={state.migrationsError}
            migrations={state.migrations}
            onRetry={() => void state.loadMigrations()}
          />
        </TabsContent>
        <TabsContent value="jobs" className="mt-0 min-h-0 flex-1">
          <DesignDataJobsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
});
