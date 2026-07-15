import { create } from "zustand";

export type SettingsCategory =
  | "general"
  | "ai-model"
  | "skills"
  | "appearance"
  | "shortcuts";

/** Token Economy — reduce context usage (1:1 aligned with Craft) */
export interface TokenEconomySettings {
  /** Master toggle */
  enabled: boolean;
  /** Strip filler words and articles from tool descriptions */
  compressToolDescriptions: boolean;
  /** Truncate tool outputs (bash/read/grep/find/ls strategies) */
  compressToolResults: boolean;
  /** Inject conciseness instruction into system prompt */
  conciseResponses: boolean;
}

export interface AppSettings {
  /** General */
  language: string;
  startupBehavior: "restore-session" | "new-session";
  /** AI Model — Pi Runtime */
  piModel: string;
  piApiKey: string;
  piBaseUrl: string;
  piThinkingLevel: "low" | "medium" | "high";
  /** AI Performance — Token Economy */
  tokenEconomy: TokenEconomySettings;
  /** Appearance */
  theme: "light" | "dark" | "system";
  fontSize: "small" | "medium" | "large";
  /** Skills */
  disabledSkillDirs: string[];
  disabledSkillIds: string[];
}

const DEFAULT_TOKEN_ECONOMY: TokenEconomySettings = {
  enabled: false,
  compressToolDescriptions: true,
  compressToolResults: true,
  conciseResponses: true,
};

const DEFAULT_SETTINGS: AppSettings = {
  language: "en",
  startupBehavior: "restore-session",
  piModel: "",
  piApiKey: "",
  piBaseUrl: "",
  piThinkingLevel: "medium",
  tokenEconomy: DEFAULT_TOKEN_ECONOMY,
  theme: "system",
  fontSize: "medium",
  disabledSkillDirs: [],
  disabledSkillIds: [],
};

function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem("workbench-settings");
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: AppSettings) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem("workbench-settings", JSON.stringify(settings));
  } catch {
    // ignore
  }
}

interface SettingsStore {
  category: SettingsCategory;
  settings: AppSettings;
  /** Navigate to a category */
  setCategory: (category: SettingsCategory) => void;
  /** Update settings partially, auto-persists */
  updateSettings: (patch: Partial<AppSettings>) => void;
  /** Reset all settings to defaults */
  resetSettings: () => void;
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  category: "general",
  settings: loadSettings(),
  setCategory: (category) => set({ category }),
  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    saveSettings(next);
    set({ settings: next });
  },
  resetSettings: () => {
    saveSettings(DEFAULT_SETTINGS);
    set({ settings: DEFAULT_SETTINGS });
  },
}));
