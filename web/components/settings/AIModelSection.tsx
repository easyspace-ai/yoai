"use client";

import { useRef, useState } from "react";
import { IconEye, IconEyeOff, IconLoader2, IconPlugConnected, IconServer } from "@tabler/icons-react";
import { cn } from "@workbench/ui/utils";
import { SettingsCard } from "./SettingsCard";
import { SettingRow } from "./SettingRow";
import { SettingsToggle } from "./SettingsToggle";
import { useSettingsStore } from "@/stores/settings-store";
import { useI18n } from "@/lib/i18n";

// ---------------------------------------------------------------------------
// Constants — mirror Craft's Pi runtime defaults
// ---------------------------------------------------------------------------

const PI_PRESET_MODELS = [
  "claude-sonnet-4-6",
  "claude-sonnet-4-5",
  "claude-opus-4-5",
  "claude-haiku-4-5",
  "gpt-5.2",
  "gpt-5.1",
  "gpt-5-mini",
  "gemini-2.5-pro",
  "gemini-2.5-flash",
  "deepseek-v4-pro",
  "deepseek-v4-flash",
] as const;

const CUSTOM_MODEL_VALUE = "__custom__";

export function AIModelSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const t = useI18n().settings.aiModel;
  const [showApiKey, setShowApiKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const model = settings.piModel || "";
  const apiKey = settings.piApiKey || "";
  const baseUrl = settings.piBaseUrl || "";
  const thinkingLevel = settings.piThinkingLevel || "medium";
  const tokenEconomy = settings.tokenEconomy;

  // ModelSelect logic — mirror Craft's ModelSelect with allowCustom
  const trimmed = model.trim();
  const isListedModel = trimmed === "" || (PI_PRESET_MODELS as readonly string[]).includes(trimmed);
  const [customSelected, setCustomSelected] = useState(!isListedModel && trimmed !== "");
  const [customDraft, setCustomDraft] = useState(trimmed);
  const [customEditing, setCustomEditing] = useState(false);
  const lastValueRef = useRef(trimmed);
  if (trimmed !== lastValueRef.current) {
    lastValueRef.current = trimmed;
    if (!customEditing && trimmed !== customDraft.trim()) {
      setCustomDraft(trimmed);
      if (isListedModel) setCustomSelected(false);
    }
  }
  const customActive = customSelected || (!isListedModel && trimmed !== "");
  const selectValue = customActive ? CUSTOM_MODEL_VALUE : trimmed;

  // ---- Connection test (visual only — real probe via RPC later) ----
  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    // Simulate a probe for now (will be replaced with real RPC later)
    await new Promise((r) => setTimeout(r, 1200));
    setTesting(false);
    if (!model.trim()) {
      setTestResult({ ok: false, message: t.noModel });
    } else if (!apiKey.trim() && !baseUrl.includes("localhost")) {
      setTestResult({ ok: false, message: t.apiKeyRequired });
    } else {
      setTestResult({ ok: true, message: t.connectionSuccess });
    }
  };

  const commonInputClass =
    "h-8 w-full min-w-0 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring";

  const THINKING_LEVELS = [
    { value: "low" as const, label: t.low, desc: t.lowDesc },
    { value: "medium" as const, label: t.medium, desc: t.mediumDesc },
    { value: "high" as const, label: t.high, desc: t.highDesc },
  ];

  const thinkingDescriptions: Record<string, string> = {
    low: t.lowDesc,
    medium: t.mediumDesc,
    high: t.highDesc,
  };

  return (
    <div className="flex flex-col gap-6">
      {/* ---- Pi Runtime Status ---- */}
      <SettingsCard title={t.piRuntime}>
        <SettingRow
          title={t.runtime}
          description={t.runtimeDesc}
          control={
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              <span className="text-[13px] font-medium text-emerald-600 dark:text-emerald-400">
                {t.ready}
              </span>
            </div>
          }
        />
        <SettingRow
          title={t.defaultProvider}
          description={t.defaultProviderDesc}
          control={
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5">
              <IconServer className="h-3.5 w-3.5 text-muted-foreground" />
              <span className="text-[13px] font-medium text-foreground">
                pi
              </span>
              <span className="rounded-full border border-emerald-300/60 bg-emerald-50 px-1.5 py-px text-[10px] font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                {t.builtIn}
              </span>
            </div>
          }
        />
      </SettingsCard>

      {/* ---- Model Configuration ---- */}
      <SettingsCard title={t.model}>
        <SettingRow
          title={t.modelTitle}
          description={t.modelDesc}
          wideControl
          control={
            <div className="grid gap-2.5">
              {/* Dropdown with presets + Custom option — mirror Craft's ModelSelect */}
              <select
                value={selectValue}
                onChange={(e) => {
                  const next = e.target.value;
                  if (next === CUSTOM_MODEL_VALUE) {
                    setCustomDraft(trimmed);
                    setCustomSelected(true);
                    return;
                  }
                  setCustomSelected(false);
                  setCustomDraft(next);
                  updateSettings({ piModel: next });
                }}
                className="h-8 w-full min-w-0 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">auto</option>
                {PI_PRESET_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value={CUSTOM_MODEL_VALUE}>{t.customModel}</option>
              </select>
              {/* Custom model input — visible when "Custom model" is selected */}
              {customActive ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={customDraft}
                    onFocus={() => setCustomEditing(true)}
                    onChange={(e) => {
                      setCustomDraft(e.target.value);
                      updateSettings({ piModel: e.target.value });
                    }}
                    onBlur={() => {
                      setCustomEditing(false);
                      const draft = customDraft.trim();
                      const stored = trimmed;
                      if (!draft) {
                        setCustomDraft(stored);
                        if (stored === "" || (PI_PRESET_MODELS as readonly string[]).includes(stored)) {
                          setCustomSelected(false);
                        }
                      } else if (draft !== stored) {
                        setCustomDraft(stored);
                      }
                    }}
                    placeholder="model-id…"
                    className={cn(commonInputClass, "flex-1 font-mono")}
                    spellCheck={false}
                  />
                  {trimmed && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomDraft("");
                        setCustomSelected(false);
                        updateSettings({ piModel: "" });
                      }}
                      className="shrink-0 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {t.clear}
                    </button>
                  )}
                </div>
              ) : null}
            </div>
          }
        />

        <SettingRow
          title={t.apiKey}
          description={t.apiKeyDesc}
          control={
            <div className="flex w-full max-w-xs items-stretch overflow-hidden rounded-lg border border-border bg-background shadow-sm focus-within:border-ring/40 focus-within:ring-1 focus-within:ring-ring/30">
              <input
                type={showApiKey ? "text" : "password"}
                value={apiKey}
                onChange={(e) => updateSettings({ piApiKey: e.target.value })}
                placeholder="sk-…"
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                className="shrink-0 border-l border-border/60 px-2.5 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                aria-label={showApiKey ? t.hideApiKey : t.showApiKey}
              >
                {showApiKey ? (
                  <IconEyeOff className="h-4 w-4" />
                ) : (
                  <IconEye className="h-4 w-4" />
                )}
              </button>
            </div>
          }
        />

        <SettingRow
          title={t.apiBaseUrl}
          description={t.apiBaseUrlDesc}
          control={
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => updateSettings({ piBaseUrl: e.target.value })}
              placeholder="https://api.anthropic.com/v1"
              className={cn(commonInputClass, "max-w-xs")}
              spellCheck={false}
            />
          }
        />
      </SettingsCard>

      {/* ---- Thinking & Reasoning ---- */}
      <SettingsCard title={t.reasoning}>
        <SettingRow
          title={t.thinkingLevel}
          description={t.thinkingLevelDesc}
          control={
            <div className="flex gap-1 rounded-lg border border-border bg-muted/30 p-1">
              {THINKING_LEVELS.map((level) => (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => updateSettings({ piThinkingLevel: level.value })}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
                    thinkingLevel === level.value
                      ? "bg-background text-foreground shadow-sm ring-1 ring-border/60"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  title={level.desc}
                >
                  {level.label}
                </button>
              ))}
            </div>
          }
        />
        <div className="px-5 pb-4">
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            {thinkingDescriptions[thinkingLevel]}
          </p>
        </div>
      </SettingsCard>

      {/* ---- AI Performance (Token Economy) ---- */}
      <SettingsCard title={t.performance}>
        <SettingRow
          title={t.reduceContext}
          description={t.reduceContextDesc}
          control={
            <SettingsToggle
              checked={tokenEconomy.enabled}
              onChange={(enabled) =>
                updateSettings({
                  tokenEconomy: { ...tokenEconomy, enabled },
                })
              }
            />
          }
        />
        {tokenEconomy.enabled && (
          <>
            <div className="px-3 pb-2">
              <p className="text-[12px] leading-relaxed text-muted-foreground">
                {t.contextSavingDesc}
              </p>
            </div>
            <div className="grid gap-3 px-3 pb-3 sm:grid-cols-3">
              <label
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                  tokenEconomy.compressToolDescriptions
                    ? "border-emerald-300/60 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/20"
                    : "border-border bg-background",
                )}
              >
                <span className="min-w-0 flex-1 text-[13px] font-medium leading-snug">
                  {t.toolDescriptions}
                </span>
                <SettingsToggle
                  checked={tokenEconomy.compressToolDescriptions}
                  onChange={(compressToolDescriptions) =>
                    updateSettings({
                      tokenEconomy: {
                        ...tokenEconomy,
                        compressToolDescriptions,
                      },
                    })
                  }
                />
              </label>
              <label
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                  tokenEconomy.compressToolResults
                    ? "border-emerald-300/60 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/20"
                    : "border-border bg-background",
                )}
              >
                <span className="min-w-0 flex-1 text-[13px] font-medium leading-snug">
                  {t.toolResults}
                </span>
                <SettingsToggle
                  checked={tokenEconomy.compressToolResults}
                  onChange={(compressToolResults) =>
                    updateSettings({
                      tokenEconomy: {
                        ...tokenEconomy,
                        compressToolResults,
                      },
                    })
                  }
                />
              </label>
              <label
                className={cn(
                  "flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors",
                  tokenEconomy.conciseResponses
                    ? "border-emerald-300/60 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/20"
                    : "border-border bg-background",
                )}
              >
                <span className="min-w-0 flex-1 text-[13px] font-medium leading-snug">
                  {t.shorterReplies}
                </span>
                <SettingsToggle
                  checked={tokenEconomy.conciseResponses}
                  onChange={(conciseResponses) =>
                    updateSettings({
                      tokenEconomy: {
                        ...tokenEconomy,
                        conciseResponses,
                      },
                    })
                  }
                />
              </label>
            </div>
          </>
        )}
      </SettingsCard>

      {/* ---- Connection Test ---- */}
      <SettingsCard title={t.connection}>
        <SettingRow
          title={t.testConnection}
          description={t.testConnectionDesc}
          control={
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestConnection()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[12px] font-medium text-muted-foreground shadow-sm transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              {testing ? (
                <IconLoader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <IconPlugConnected className="h-3.5 w-3.5" />
              )}
              {t.testConnectionBtn}
            </button>
          }
        />
        {testResult && (
          <div className="px-5 pb-3">
            <div
              className={cn(
                "rounded-lg border px-3 py-2.5 text-[12.5px] leading-5",
                testResult.ok
                  ? "border-emerald-300/80 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/25 dark:text-emerald-200"
                  : "border-red-300/80 bg-red-50 text-red-800 dark:border-red-800/70 dark:bg-red-950/25 dark:text-red-200",
              )}
            >
              {testResult.message}
            </div>
          </div>
        )}
      </SettingsCard>
    </div>
  );
}
