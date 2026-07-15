import { create } from "zustand";
import { workspaceApi, type WsFileTreeNode } from "@/lib/api";
import { renameNodeInTree } from "@/lib/kb/file-tree-utils";

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  size?: number;
  children: FileTreeNode[];
  loaded: boolean;
}

interface KnowledgeState {
  // Workspace
  workspacePath: string | null;
  workspaceName: string;
  workspaceOpen: boolean;

  // Tree
  rootTree: FileTreeNode[];
  treeLoading: boolean;

  // Editor
  selectedFilePath: string | null;
  fileContent: string;
  originalContent: string;
  isDirty: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";

  // Actions: Workspace
  openWorkspace: (path: string) => Promise<void>;
  closeWorkspace: () => void;

  // Actions: Tree
  loadTreeRoot: () => Promise<void>;
  loadTreeChildren: (dirPath: string) => Promise<void>;

  // Actions: File
  selectFile: (path: string) => Promise<void>;
  setFileContent: (content: string) => void;
  saveFile: () => Promise<void>;
  createFile: (dirPath: string, name: string) => Promise<void>;
  renameFile: (oldPath: string, newPath: string) => Promise<void>;
  deleteFile: (path: string) => Promise<void>;
}

function backendToFrontend(nodes: WsFileTreeNode[]): FileTreeNode[] {
  return nodes
    .map((n) => ({
      name: n.name,
      path: n.path,
      isDir: n.isDir,
      size: n.size,
      children: [] as FileTreeNode[],
      loaded: false,
    }))
    .sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

function mergeChildren(
  existing: FileTreeNode[],
  incoming: FileTreeNode[],
): FileTreeNode[] {
  const existingMap = new Map(existing.map((c) => [c.path, c]));
  for (const inc of incoming) {
    const ex = existingMap.get(inc.path);
    if (ex && ex.isDir) {
      // Preserve already-loaded children
      existingMap.set(inc.path, { ...inc, children: ex.children, loaded: ex.loaded });
    } else {
      existingMap.set(inc.path, inc);
    }
  }
  // Return sorted: dirs first, then alpha
  return [...existingMap.values()].sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function findAndUpdateChildren(
  nodes: FileTreeNode[],
  dirPath: string,
  newChildren: FileTreeNode[],
): FileTreeNode[] {
  return nodes.map((n) => {
    if (n.path === dirPath) {
      return {
        ...n,
        children: mergeChildren(n.children, newChildren),
        loaded: true,
      };
    }
    if (n.children.length > 0) {
      return { ...n, children: findAndUpdateChildren(n.children, dirPath, newChildren) };
    }
    return n;
  });
}

export const useKnowledgeStore = create<KnowledgeState>((set, get) => ({
  workspacePath: null,
  workspaceName: "",
  workspaceOpen: false,

  rootTree: [],
  treeLoading: false,

  selectedFilePath: null,
  fileContent: "",
  originalContent: "",
  isDirty: false,
  saveStatus: "idle",

  // --- Workspace ---
  openWorkspace: async (path: string) => {
    const result = await workspaceApi.open(path);
    set({
      workspacePath: result.path,
      workspaceName: path.split("/").pop() || result.path,
      workspaceOpen: true,
      rootTree: [],
      selectedFilePath: null,
      fileContent: "",
      originalContent: "",
      isDirty: false,
    });
    get().loadTreeRoot();
  },

  closeWorkspace: () => {
    set({
      workspacePath: null,
      workspaceName: "",
      workspaceOpen: false,
      rootTree: [],
      selectedFilePath: null,
    });
  },

  // --- Tree ---
  loadTreeRoot: async () => {
    set({ treeLoading: true });
    try {
      const nodes = await workspaceApi.tree("");
      const tree = backendToFrontend(nodes);
      set({ rootTree: tree, treeLoading: false });
    } catch {
      set({ treeLoading: false });
    }
  },

  loadTreeChildren: async (dirPath: string) => {
    try {
      const nodes = await workspaceApi.tree(dirPath);
      const children = backendToFrontend(nodes);
      set((s) => ({
        rootTree: findAndUpdateChildren(s.rootTree, dirPath, children),
      }));
    } catch {
      // ignore
    }
  },

  // --- File ---
  selectFile: async (path: string) => {
    set({ selectedFilePath: path, fileContent: "", saveStatus: "idle" });
    try {
      const result = await workspaceApi.getFile(path);
      set({
        fileContent: result.content,
        originalContent: result.content,
        isDirty: false,
      });
    } catch {
      set({ fileContent: "", originalContent: "", isDirty: false });
    }
  },

  setFileContent: (content: string) => {
    const { originalContent } = get();
    set({
      fileContent: content,
      isDirty: content !== originalContent,
      saveStatus: "idle",
    });
  },

  saveFile: async () => {
    const { selectedFilePath, fileContent } = get();
    if (!selectedFilePath) return;

    set({ saveStatus: "saving" });
    try {
      await workspaceApi.saveFile(selectedFilePath, fileContent);
      set({
        originalContent: fileContent,
        isDirty: false,
        saveStatus: "saved",
      });
      setTimeout(() => set({ saveStatus: "idle" }), 2000);
    } catch {
      set({ saveStatus: "error" });
    }
  },

  createFile: async (dirPath: string, name: string) => {
    const filePath = dirPath ? `${dirPath}/${name}` : name;
    try {
      await workspaceApi.createFile(filePath);
      // Reload the parent directory
      get().loadTreeChildren(dirPath || "");
      // Also update root if dirPath is empty
      if (!dirPath) get().loadTreeRoot();
    } catch {
      // ignore
    }
  },

  renameFile: async (oldPath: string, newPath: string) => {
    try {
      await workspaceApi.renameFile(oldPath, newPath);
      set((s) => ({
        rootTree: renameNodeInTree(
          { name: "", path: "", isDir: true, children: s.rootTree, loaded: true },
          oldPath,
          newPath,
        ).children || [],
      }));
      // Update selected file path if it was the renamed file
      if (get().selectedFilePath === oldPath) {
        set({ selectedFilePath: newPath });
      }
    } catch {
      // ignore
    }
  },

  deleteFile: async (path: string) => {
    try {
      await workspaceApi.deleteFile(path);
      if (get().selectedFilePath === path) {
        set({ selectedFilePath: null, fileContent: "", originalContent: "", isDirty: false });
      }
      get().loadTreeRoot();
    } catch {
      // ignore
    }
  },
}));
