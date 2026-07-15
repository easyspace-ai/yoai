import { create } from "zustand";
import { designApi, type DesignProject, type DesignTemplate, type DevServerStatus } from "@/lib/api";

interface DesignState {
  // Template
  templates: DesignTemplate[];
  templatesLoading: boolean;

  // Projects
  projects: DesignProject[];
  projectsLoading: boolean;
  currentProject: DesignProject | null;
  currentProjectLoading: boolean;

  // Project files
  fileTree: string[];
  fileTreeLoading: boolean;
  openFile: { path: string; content: string } | null;
  openFileLoading: boolean;

  // Dev server
  devServerStatus: DevServerStatus | null;

  // Actions
  loadTemplates: () => Promise<void>;
  loadProjects: (workspaceId: string) => Promise<void>;
  loadProject: (id: string, workspaceId: string) => Promise<void>;
  createProject: (data: {
    workspace_id: string;
    name: string;
    template?: string;
    kind?: string;
    prompt?: string;
  }) => Promise<DesignProject>;
  deleteProject: (id: string, workspaceId: string) => Promise<void>;
  loadFileTree: (id: string, workspaceId: string) => Promise<void>;
  readFile: (id: string, workspaceId: string, filepath: string) => Promise<void>;
  writeFile: (id: string, workspaceId: string, filepath: string, content: string) => Promise<void>;
  closeFile: () => void;
  loadDevServerStatus: (id: string) => Promise<void>;
  startDevServer: (id: string, workspaceId: string) => Promise<void>;
  stopDevServer: (id: string, workspaceId: string) => Promise<void>;
  restartDevServer: (id: string, workspaceId: string) => Promise<void>;
  clearCurrentProject: () => void;
}

export const useDesignStore = create<DesignState>((set, get) => ({
  templates: [],
  templatesLoading: false,
  projects: [],
  projectsLoading: false,
  currentProject: null,
  currentProjectLoading: false,
  fileTree: [],
  fileTreeLoading: false,
  openFile: null,
  openFileLoading: false,
  devServerStatus: null,

  loadTemplates: async () => {
    set({ templatesLoading: true });
    try {
      const res = await designApi.listTemplates();
      set({ templates: res.templates });
    } finally {
      set({ templatesLoading: false });
    }
  },

  loadProjects: async (workspaceId) => {
    set({ projectsLoading: true });
    try {
      const res = await designApi.listProjects(workspaceId);
      set({ projects: res.projects });
    } finally {
      set({ projectsLoading: false });
    }
  },

  loadProject: async (id, workspaceId) => {
    set({ currentProjectLoading: true });
    try {
      const project = await designApi.getProject(id, workspaceId);
      set({ currentProject: project });
    } finally {
      set({ currentProjectLoading: false });
    }
  },

  createProject: async (data) => {
    const project = await designApi.createProject(data);
    set((s) => ({ projects: [project, ...s.projects] }));
    return project;
  },

  deleteProject: async (id, workspaceId) => {
    await designApi.deleteProject(id, workspaceId);
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== id),
      currentProject: s.currentProject?.id === id ? null : s.currentProject,
    }));
  },

  loadFileTree: async (id, workspaceId) => {
    set({ fileTreeLoading: true });
    try {
      const res = await designApi.listProjectFiles(id, workspaceId);
      set({ fileTree: res.files });
    } finally {
      set({ fileTreeLoading: false });
    }
  },

  readFile: async (id, workspaceId, filepath) => {
    set({ openFileLoading: true });
    try {
      const res = await designApi.readProjectFile(id, workspaceId, filepath);
      set({ openFile: { path: res.path, content: res.content } });
    } finally {
      set({ openFileLoading: false });
    }
  },

  writeFile: async (id, workspaceId, filepath, content) => {
    await designApi.writeProjectFile(id, workspaceId, filepath, content);
    set((s) => ({
      openFile: s.openFile?.path === filepath ? { path: filepath, content } : s.openFile,
    }));
  },

  closeFile: () => set({ openFile: null }),

  loadDevServerStatus: async (id) => {
    try {
      const status = await designApi.devServerStatus(id);
      set({ devServerStatus: status });
    } catch {
      // Dev server may not be running yet
    }
  },

  startDevServer: async (id, workspaceId) => {
    try {
      await designApi.startDevServer(id, workspaceId);
      await get().loadDevServerStatus(id);
    } catch {
      // Ignore errors
    }
  },

  stopDevServer: async (id, workspaceId) => {
    try {
      await designApi.stopDevServer(id, workspaceId);
      set({ devServerStatus: null });
    } catch {
      // Ignore errors
    }
  },

  restartDevServer: async (id, workspaceId) => {
    try {
      await designApi.restartDevServer(id, workspaceId);
      await get().loadDevServerStatus(id);
    } catch {
      // Ignore errors
    }
  },

  clearCurrentProject: () =>
    set({
      currentProject: null,
      fileTree: [],
      openFile: null,
      devServerStatus: null,
    }),
}));
