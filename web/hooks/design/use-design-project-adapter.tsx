"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  designPreviewUrl,
  ensureDesignDevServer,
  getDesignDevServerStatus,
  listDesignProjectFiles,
  readDesignProjectFile,
  writeDesignProjectFile,
  type DesignDevServerStatus,
  type DesignProject,
} from "@/lib/design/design-api";
import { buildDesignFileTree, type FileTreeNode } from "@/lib/design/design-file-tree";

export type DesignOpenFile = {
  path: string;
  name: string;
  content: string;
  originalContent: string;
  isDirty: boolean;
  isSaving: boolean;
};

export type DesignPreviewState = {
  ready: boolean;
  loading: boolean;
  status: string;
  message: string | null;
  ensurePreview: () => Promise<void>;
};

export type DesignProjectAdapter = {
  projectId: string;
  workspaceId: string;
  project: DesignProject | null;
  previewUrl: string;
  preview: DesignPreviewState;
  fileTree: FileTreeNode | null;
  filesLoading: boolean;
  filesError: string | null;
  refreshFiles: () => Promise<void>;
  activeFilePath: string | null;
  openFile: DesignOpenFile | null;
  openFileByPath: (path: string) => Promise<void>;
  closeFile: () => void;
  updateFileContent: (content: string) => void;
  saveActiveFile: () => Promise<void>;
  restartPreview: () => Promise<void>;
};

type DesignProjectAdapterProviderProps = {
  projectId: string;
  workspaceId: string;
  project: DesignProject | null;
  onProjectRefresh?: () => void;
  children: ReactNode;
};

const DesignProjectAdapterContext = createContext<DesignProjectAdapter | null>(null);

export function DesignProjectAdapterProvider({
  projectId,
  workspaceId,
  project,
  onProjectRefresh,
  children,
}: DesignProjectAdapterProviderProps) {
  const adapter = useDesignProjectAdapterState(projectId, workspaceId, project, onProjectRefresh);
  return (
    <DesignProjectAdapterContext.Provider value={adapter}>
      {children}
    </DesignProjectAdapterContext.Provider>
  );
}

export function useDesignProjectAdapter(): DesignProjectAdapter {
  const adapter = useContext(DesignProjectAdapterContext);
  if (!adapter) {
    throw new Error("useDesignProjectAdapter must be used within DesignProjectAdapterProvider");
  }
  return adapter;
}

function useDesignProjectFileTree(
  projectId: string,
  workspaceId: string,
  setFilesError: (error: string | null) => void,
) {
  const [fileTree, setFileTree] = useState<FileTreeNode | null>(null);
  const [filesLoading, setFilesLoading] = useState(true);

  const refreshFiles = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    setFilesLoading(true);
    setFilesError(null);
    try {
      const paths = await listDesignProjectFiles(projectId, workspaceId);
      setFileTree(buildDesignFileTree(paths));
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : "Failed to load files");
      setFileTree(buildDesignFileTree([]));
    } finally {
      setFilesLoading(false);
    }
  }, [projectId, workspaceId, setFilesError]);

  useEffect(() => {
    void refreshFiles();
  }, [refreshFiles]);

  useEffect(() => {
    if (!projectId || !workspaceId || !filesLoading) return;
    const timer = setInterval(() => void refreshFiles(), 3000);
    return () => clearInterval(timer);
  }, [projectId, workspaceId, filesLoading, refreshFiles]);

  return { fileTree, filesLoading, refreshFiles };
}

function useDesignProjectFileEditor(
  projectId: string,
  workspaceId: string,
  refreshFiles: () => Promise<void>,
  setFilesError: (error: string | null) => void,
) {
  const [activeFilePath, setActiveFilePath] = useState<string | null>(null);
  const [openFile, setOpenFile] = useState<DesignOpenFile | null>(null);

  const openFileByPath = useCallback(
    async (path: string) => {
      if (!projectId || !workspaceId) return;
      setActiveFilePath(path);
      try {
        const response = await readDesignProjectFile(projectId, workspaceId, path);
        const name = path.split("/").pop() || path;
        setOpenFile({
          path,
          name,
          content: response.content,
          originalContent: response.content,
          isDirty: false,
          isSaving: false,
        });
      } catch (err) {
        setFilesError(err instanceof Error ? err.message : "Failed to open file");
      }
    },
    [projectId, workspaceId, setFilesError],
  );

  const closeFile = useCallback(() => {
    setActiveFilePath(null);
    setOpenFile(null);
  }, []);

  const updateFileContent = useCallback((content: string) => {
    setOpenFile((current) =>
      current
        ? {
            ...current,
            content,
            isDirty: content !== current.originalContent,
          }
        : current,
    );
  }, []);

  const saveActiveFile = useCallback(async () => {
    if (!openFile || !projectId || !workspaceId) return;
    setOpenFile((current) => (current ? { ...current, isSaving: true } : current));
    try {
      await writeDesignProjectFile(projectId, workspaceId, openFile.path, openFile.content);
      setOpenFile((current) =>
        current
          ? {
              ...current,
              originalContent: current.content,
              isDirty: false,
              isSaving: false,
            }
          : current,
      );
      await refreshFiles();
    } catch (err) {
      setFilesError(err instanceof Error ? err.message : "Failed to save file");
      setOpenFile((current) => (current ? { ...current, isSaving: false } : current));
    }
  }, [openFile, projectId, workspaceId, refreshFiles, setFilesError]);

  return {
    activeFilePath,
    openFile,
    openFileByPath,
    closeFile,
    updateFileContent,
    saveActiveFile,
  };
}

const PREVIEW_POLL_MS = 2000;
const PREVIEW_MAX_ATTEMPTS = 45;

function useDesignPreviewLifecycle(
  projectId: string,
  workspaceId: string,
  project: DesignProject | null,
  onProjectRefresh?: () => void,
) {
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState(project?.status ?? "creating");
  const [message, setMessage] = useState<string | null>(project?.status_message ?? null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPoll = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const applyStatus = useCallback(
    (payload: DesignDevServerStatus) => {
      setStatus(payload.status);
      setMessage(payload.status_message ?? payload.devServer?.exitError ?? null);
      if (payload.status === "running" && payload.devServer?.healthy) {
        setReady(true);
        setLoading(false);
        clearPoll();
        onProjectRefresh?.();
      }
    },
    [clearPoll, onProjectRefresh],
  );

  const pollUntilReady = useCallback(async () => {
    let attempts = 0;
    clearPoll();
    pollRef.current = setInterval(() => {
      attempts += 1;
      void getDesignDevServerStatus(projectId, workspaceId)
        .then(applyStatus)
        .catch((err) => {
          setMessage(err instanceof Error ? err.message : "Failed to check preview status");
        });
      if (attempts >= PREVIEW_MAX_ATTEMPTS) {
        setLoading(false);
        clearPoll();
      }
    }, PREVIEW_POLL_MS);
  }, [applyStatus, clearPoll, projectId, workspaceId]);

  const ensurePreview = useCallback(async () => {
    if (!projectId || !workspaceId) return;
    setLoading(true);
    setReady(false);
    try {
      const current = await getDesignDevServerStatus(projectId, workspaceId);
      applyStatus(current);
      if (current.status === "running" && current.devServer?.healthy) {
        return;
      }
      await ensureDesignDevServer(projectId, workspaceId);
      await pollUntilReady();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to start preview");
      setLoading(false);
    }
  }, [applyStatus, pollUntilReady, projectId, workspaceId]);

  useEffect(() => {
    if (!projectId || !workspaceId) return;
    void ensurePreview();
    return clearPoll;
  }, [projectId, workspaceId, ensurePreview, clearPoll]);

  useEffect(() => {
    if (project?.status) setStatus(project.status);
    if (project?.status_message) setMessage(project.status_message);
  }, [project?.status, project?.status_message]);

  return {
    preview: { ready, loading, status, message, ensurePreview },
    restartPreview: ensurePreview,
  };
}

function useDesignProjectAdapterState(
  projectId: string,
  workspaceId: string,
  project: DesignProject | null,
  onProjectRefresh?: () => void,
): DesignProjectAdapter {
  const [filesError, setFilesError] = useState<string | null>(null);
  const { fileTree, filesLoading, refreshFiles } = useDesignProjectFileTree(
    projectId,
    workspaceId,
    setFilesError,
  );
  const fileEditor = useDesignProjectFileEditor(
    projectId,
    workspaceId,
    refreshFiles,
    setFilesError,
  );
  const previewUrl = useMemo(
    () => designPreviewUrl(projectId, workspaceId),
    [projectId, workspaceId],
  );
  const { preview, restartPreview } = useDesignPreviewLifecycle(
    projectId,
    workspaceId,
    project,
    onProjectRefresh,
  );

  return {
    projectId,
    workspaceId,
    project,
    previewUrl,
    preview,
    fileTree,
    filesLoading,
    filesError,
    refreshFiles,
    ...fileEditor,
    restartPreview,
  };
}
