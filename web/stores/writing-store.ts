import { create } from "zustand";
import { writingApi, type WritingTemplate, type Document } from "@/lib/api";

export interface OutlineItem {
  id: string;
  title: string;
  level: number;
  children: OutlineItem[];
  collapsed: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

interface WritingState {
  // Templates
  templates: WritingTemplate[];
  selectedTemplateId: string | null;
  templatesLoading: boolean;

  // Documents
  documents: Document[];
  selectedDocumentId: string | null;
  documentsLoading: boolean;

  // Editor
  documentTitle: string;
  documentContent: string;
  originalContent: string;
  isDirty: boolean;
  saveStatus: "idle" | "saving" | "saved" | "error";

  // Outline
  outline: OutlineItem[];
  selectedOutlineId: string | null;

  // AI Chat
  chatMessages: ChatMessage[];
  chatInput: string;
  chatLoading: boolean;

  // Actions: Templates
  loadTemplates: () => Promise<void>;
  selectTemplate: (id: string | null) => void;

  // Actions: Documents
  loadDocuments: () => Promise<void>;
  createDocument: (title: string, templateId?: string) => void;
  selectDocument: (id: string) => void;
  deleteDocument: (id: string) => void;

  // Actions: Editor
  setDocumentTitle: (title: string) => void;
  setDocumentContent: (content: string) => void;
  saveDocument: () => Promise<void>;

  // Actions: Outline
  setOutline: (outline: OutlineItem[]) => void;
  addOutlineItem: (parentId: string | null, title: string) => void;
  removeOutlineItem: (id: string) => void;
  toggleOutlineCollapse: (id: string) => void;
  selectOutlineItem: (id: string | null) => void;
  moveOutlineItem: (id: string, direction: "up" | "down") => void;

  // Actions: AI Chat
  setChatInput: (input: string) => void;
  sendChatMessage: () => Promise<void>;
  clearChat: () => void;
}

let outlineIdCounter = 0;

function generateOutlineFromDocument(_content: string): OutlineItem[] {
  // Parse markdown headings into outline
  const lines = _content.split("\n");
  const root: OutlineItem[] = [];
  const stack: OutlineItem[] = [];

  for (const line of lines) {
    const match = line.match(/^(#{1,6})\s+(.+)$/);
    if (!match) continue;
    const level = match[1].length;
    const title = match[2].trim();
    const item: OutlineItem = {
      id: `outline-${++outlineIdCounter}`,
      title,
      level,
      children: [],
      collapsed: false,
    };

    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }

    if (stack.length === 0) {
      root.push(item);
    } else {
      stack[stack.length - 1].children.push(item);
    }
    stack.push(item);
  }

  return root;
}

export const useWritingStore = create<WritingState>((set, get) => ({
  templates: [],
  selectedTemplateId: null,
  templatesLoading: false,

  documents: [],
  selectedDocumentId: null,
  documentsLoading: false,

  documentTitle: "",
  documentContent: "",
  originalContent: "",
  isDirty: false,
  saveStatus: "idle",

  outline: [],
  selectedOutlineId: null,

  chatMessages: [],
  chatInput: "",
  chatLoading: false,

  // --- Templates ---
  loadTemplates: async () => {
    set({ templatesLoading: true });
    try {
      const templates = await writingApi.listTemplates();
      set({ templates, templatesLoading: false });
    } catch {
      set({ templatesLoading: false });
    }
  },

  selectTemplate: (id: string | null) => {
    set({ selectedTemplateId: id });
  },

  // --- Documents ---
  loadDocuments: async () => {
    set({ documentsLoading: true });
    try {
      const documents = await writingApi.listDocuments();
      set({ documents, documentsLoading: false });
    } catch {
      set({ documentsLoading: false });
    }
  },

  createDocument: (title: string, templateId?: string) => {
    const id = `doc-${Date.now()}`;
    const doc: Document = {
      id,
      title,
      content: "",
      templateId: templateId || "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    set((s) => ({
      documents: [...s.documents, doc],
      selectedDocumentId: id,
      documentTitle: title,
      documentContent: "",
      originalContent: "",
      isDirty: false,
      outline: [],
    }));
    // Persist to backend
    writingApi.saveDocument(id, title, "").catch(() => {});
  },

  selectDocument: (id: string) => {
    const doc = get().documents.find((d) => d.id === id);
    if (doc) {
      set({
        selectedDocumentId: id,
        documentTitle: doc.title,
        documentContent: doc.content,
        originalContent: doc.content,
        isDirty: false,
        outline: generateOutlineFromDocument(doc.content),
      });
    }
  },

  deleteDocument: (id: string) => {
    set((s) => ({
      documents: s.documents.filter((d) => d.id !== id),
      selectedDocumentId:
        s.selectedDocumentId === id ? null : s.selectedDocumentId,
      documentTitle: s.selectedDocumentId === id ? "" : s.documentTitle,
      documentContent: s.selectedDocumentId === id ? "" : s.documentContent,
    }));
  },

  // --- Editor ---
  setDocumentTitle: (title: string) => {
    set((s) => ({
      documentTitle: title,
      isDirty: true,
      documents: s.documents.map((d) =>
        d.id === s.selectedDocumentId ? { ...d, title } : d,
      ),
    }));
  },

  setDocumentContent: (content: string) => {
    const { originalContent } = get();
    set({
      documentContent: content,
      isDirty: content !== originalContent,
      saveStatus: "idle",
    });
  },

  saveDocument: async () => {
    const { selectedDocumentId, documentTitle, documentContent } = get();
    if (!selectedDocumentId) return;

    set({ saveStatus: "saving" });
    try {
      await writingApi.saveDocument(
        selectedDocumentId,
        documentTitle,
        documentContent,
      );
      set({
        originalContent: documentContent,
        isDirty: false,
        saveStatus: "saved",
        outline: generateOutlineFromDocument(documentContent),
      });
      setTimeout(() => set({ saveStatus: "idle" }), 2000);
    } catch {
      set({ saveStatus: "error" });
    }
  },

  // --- Outline ---
  setOutline: (outline: OutlineItem[]) => set({ outline }),

  addOutlineItem: (parentId: string | null, title: string) => {
    const item: OutlineItem = {
      id: `outline-${++outlineIdCounter}`,
      title,
      level: 1,
      children: [],
      collapsed: false,
    };

    if (!parentId) {
      set((s) => ({ outline: [...s.outline, item] }));
    } else {
      const addTo = (items: OutlineItem[]): OutlineItem[] =>
        items.map((i) =>
          i.id === parentId
            ? { ...i, children: [...i.children, { ...item, level: i.level + 1 }] }
            : { ...i, children: addTo(i.children) },
        );
      set((s) => ({ outline: addTo(s.outline) }));
    }
  },

  removeOutlineItem: (id: string) => {
    const remove = (items: OutlineItem[]): OutlineItem[] =>
      items.filter((i) => i.id !== id).map((i) => ({
        ...i,
        children: remove(i.children),
      }));
    set((s) => ({ outline: remove(s.outline) }));
  },

  toggleOutlineCollapse: (id: string) => {
    const toggle = (items: OutlineItem[]): OutlineItem[] =>
      items.map((i) =>
        i.id === id
          ? { ...i, collapsed: !i.collapsed }
          : { ...i, children: toggle(i.children) },
      );
    set((s) => ({ outline: toggle(s.outline) }));
  },

  selectOutlineItem: (id: string | null) =>
    set({ selectedOutlineId: id }),

  moveOutlineItem: (id: string, direction: "up" | "down") => {
    // Simple flat-level move
    const findParent = (
      items: OutlineItem[],
      targetId: string,
    ): { parent: OutlineItem[]; index: number } | null => {
      for (let i = 0; i < items.length; i++) {
        if (items[i].id === targetId) return { parent: items, index: i };
        const found = findParent(items[i].children, targetId);
        if (found) return found;
      }
      return null;
    };

    const result = findParent(get().outline, id);
    if (!result) return;

    const { parent, index } = result;
    const newIndex = direction === "up" ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= parent.length) return;

    const items = [...parent];
    [items[index], items[newIndex]] = [items[newIndex], items[index]];
    parent.splice(0, parent.length, ...items);

    set((s) => ({ outline: [...s.outline] }));
  },

  // --- AI Chat ---
  setChatInput: (input: string) => set({ chatInput: input }),

  sendChatMessage: async () => {
    const { chatInput, documentContent, chatMessages } = get();
    if (!chatInput.trim()) return;

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: "user",
      content: chatInput,
      timestamp: new Date().toISOString(),
    };

    set({
      chatMessages: [...chatMessages, userMsg],
      chatInput: "",
      chatLoading: true,
    });

    // Simulated AI response
    setTimeout(() => {
      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: "assistant",
        content:
          "I've analyzed your request. Here's a suggested continuation:\n\n" +
          "> This is a placeholder AI response. Connect to an AI provider to get real suggestions based on your document context.",
        timestamp: new Date().toISOString(),
      };
      set((s) => ({
        chatMessages: [...s.chatMessages, assistantMsg],
        chatLoading: false,
      }));
    }, 1000);
  },

  clearChat: () => set({ chatMessages: [] }),
}));
