"use client";

import { SettingsCard } from "./SettingsCard";
import { SettingRow } from "./SettingRow";
import { useSettingsStore } from "@/stores/settings-store";
import { useI18n } from "@/lib/i18n";

export function GeneralSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const t = useI18n().settings.general;

  return (
    <div className="flex flex-col gap-6">
      <SettingsCard title={t.title}>
        <SettingRow
          title={t.language}
          description={t.languageDesc}
          control={
            <select
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value })}
              className="h-8 w-36 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="en">English</option>
              <option value="zh-CN">中文 (简体)</option>
              <option value="zh-TW">中文 (繁體)</option>
              <option value="ja">日本語</option>
            </select>
          }
        />
        <SettingRow
          title={t.startup}
          description={t.startupDesc}
          control={
            <select
              value={settings.startupBehavior}
              onChange={(e) =>
                updateSettings({
                  startupBehavior: e.target.value as "restore-session" | "new-session",
                })
              }
              className="h-8 w-40 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="restore-session">{t.restoreLastSession}</option>
              <option value="new-session">{t.newSession}</option>
            </select>
          }
        />
      </SettingsCard>
    </div>
  );
}
