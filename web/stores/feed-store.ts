import { create } from "zustand";
import { feedApi, type FeedSource, type FeedArticle } from "@/lib/api";

export type ListMode = "latest" | "digest";
export type FilterType = "all" | "unread" | "starred" | "today" | "podcasts";

interface FeedState {
  // Sources
  sources: FeedSource[];
  sourcesLoading: boolean;
  selectedSourceId: string | null;

  // Articles
  articles: FeedArticle[];
  articlesLoading: boolean;
  selectedArticleId: string | null;

  // Filters
  filter: FilterType;
  listMode: ListMode;

  // Search
  searchQuery: string;

  // Audio/Podcast
  currentAudio: {
    url: string;
    title: string;
    feedTitle: string;
    duration: string;
  } | null;

  // Settings
  rsshubBaseUrl: string;
  imageFreeMode: boolean;

  // Dialogs
  subscribeOpen: boolean;
  settingsOpen: boolean;

  // Actions: Sources
  loadSources: () => Promise<void>;
  addSource: (url: string, folder?: string) => Promise<void>;
  renameSource: (id: string, title: string) => Promise<void>;
  refreshSource: (id: string) => Promise<void>;
  deleteSource: (id: string) => Promise<void>;
  selectSource: (id: string | null) => void;

  // Actions: Articles
  loadArticles: () => Promise<void>;
  selectArticle: (id: string) => void;
  markRead: (id: string) => Promise<void>;
  toggleStar: (id: string) => Promise<void>;
  fetchFullContent: (url: string) => Promise<string | null>;

  // Actions: Filters
  setFilter: (filter: FilterType) => void;
  setListMode: (mode: ListMode) => void;
  setSearchQuery: (q: string) => void;

  // Actions: Audio
  playAudio: (url: string, title: string, feedTitle: string, duration: string) => void;
  stopAudio: () => void;
  toggleImageFreeMode: () => void;

  // Actions: Settings
  loadSettings: () => Promise<void>;
  saveRsshubUrl: (url: string) => Promise<void>;

  // Actions: Dialogs
  setSubscribeOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  sources: [],
  sourcesLoading: false,
  selectedSourceId: null,

  articles: [],
  articlesLoading: false,
  selectedArticleId: null,

  filter: "all",
  listMode: "latest",
  searchQuery: "",

  currentAudio: null,

  rsshubBaseUrl: "",
  imageFreeMode: localStorage.getItem("feed-imageFreeMode") === "true",

  subscribeOpen: false,
  settingsOpen: false,

  // --- Sources ---
  loadSources: async () => {
    set({ sourcesLoading: true });
    try {
      const sources = await feedApi.listSources();
      set({ sources, sourcesLoading: false });
    } catch {
      set({ sourcesLoading: false });
    }
  },

  addSource: async (url: string, folder?: string) => {
    const source = await feedApi.addSource(url, folder);
    set((s) => ({
      sources: [...s.sources, source],
      subscribeOpen: false,
      selectedSourceId: source.id,
    }));
    get().loadArticles();
  },

  renameSource: async (id: string, title: string) => {
    await feedApi.renameSource(id, title);
    set((s) => ({
      sources: s.sources.map((src) =>
        src.id === id ? { ...src, title } : src,
      ),
    }));
  },

  refreshSource: async (id: string) => {
    await feedApi.refreshSource(id);
    get().loadSources();
    get().loadArticles();
  },

  deleteSource: async (id: string) => {
    await feedApi.deleteSource(id);
    set((s) => ({
      sources: s.sources.filter((src) => src.id !== id),
      selectedSourceId: s.selectedSourceId === id ? null : s.selectedSourceId,
    }));
    get().loadArticles();
  },

  selectSource: (id: string | null) => {
    set({ selectedSourceId: id, selectedArticleId: null, searchQuery: "" });
    get().loadArticles();
  },

  // --- Articles ---
  loadArticles: async () => {
    const { selectedSourceId, filter } = get();
    set({ articlesLoading: true });
    try {
      const articles = await feedApi.listArticles(
        selectedSourceId || undefined,
        filter !== "all" ? filter : undefined,
      );
      set({ articles, articlesLoading: false });
    } catch {
      set({ articlesLoading: false });
    }
  },

  selectArticle: (id: string) => {
    set({ selectedArticleId: id });
    // Auto-mark as read
    const article = get().articles.find((a) => a.id === id);
    if (article && !article.isRead) {
      get().markRead(id);
    }
  },

  markRead: async (id: string) => {
    try {
      await feedApi.markRead(id);
      set((s) => ({
        articles: s.articles.map((a) =>
          a.id === id ? { ...a, isRead: true } : a,
        ),
      }));
    } catch {
      // ignore
    }
  },

  toggleStar: async (id: string) => {
    try {
      await feedApi.toggleStar(id);
      set((s) => ({
        articles: s.articles.map((a) =>
          a.id === id ? { ...a, isStarred: !a.isStarred } : a,
        ),
      }));
    } catch {
      // ignore
    }
  },

  fetchFullContent: async (url: string) => {
    try {
      const result = await feedApi.fetchContent(url);
      return result.content || null;
    } catch {
      return null;
    }
  },

  // --- Filters ---
  setFilter: (filter: FilterType) => {
    set({ filter, selectedSourceId: null, searchQuery: "" });
    get().loadArticles();
  },

  setListMode: (mode: ListMode) => {
    set({ listMode: mode });
    get().loadArticles();
  },

  setSearchQuery: (q: string) => {
    set({ searchQuery: q });
  },

  // --- Audio ---
  playAudio: (url: string, title: string, feedTitle: string, duration: string) => {
    set({
      currentAudio: { url, title, feedTitle, duration },
    });
  },

  stopAudio: () => {
    set({ currentAudio: null });
  },

  toggleImageFreeMode: () => {
    const next = !get().imageFreeMode;
    localStorage.setItem("feed-imageFreeMode", String(next));
    set({ imageFreeMode: next });
  },

  // --- Settings ---
  loadSettings: async () => {
    try {
      const settings = await feedApi.getSettings();
      set({ rsshubBaseUrl: settings.rsshub_base_url || "" });
    } catch {
      // ignore
    }
  },

  saveRsshubUrl: async (url: string) => {
    try {
      await feedApi.updateSettings({ rsshub_base_url: url });
      set({ rsshubBaseUrl: url });
    } catch {
      // ignore
    }
  },

  // --- Dialogs ---
  setSubscribeOpen: (open: boolean) => set({ subscribeOpen: open }),
  setSettingsOpen: (open: boolean) => set({ settingsOpen: open }),
}));
