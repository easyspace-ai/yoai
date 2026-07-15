"use client";

import { SettingsCard } from "./SettingsCard";
import { SettingRow } from "./SettingRow";
import { useSettingsStore } from "@/stores/settings-store";

export function AppearanceSection() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const themeOptions = [
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
  ] as const;

  const fontSizeOptions = [
    { value: "small", label: "Small" },
    { value: "medium", label: "Medium" },
    { value: "large", label: "Large" },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <SettingsCard title="Appearance">
        <SettingRow
          title="Theme"
          description="Select the color theme for the interface"
          control={
            <div className="flex gap-1 rounded-lg border border-border bg-muted/30 p-0.5">
              {themeOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => updateSettings({ theme: opt.value })}
                  className={`px-3 py-1 text-[13px] rounded-md transition-colors ${
                    settings.theme === opt.value
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        />
        <SettingRow
          title="Font size"
          description="Adjust the interface font size"
          control={
            <div className="flex gap-1 rounded-lg border border-border bg-muted/30 p-0.5">
              {fontSizeOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => updateSettings({ fontSize: opt.value })}
                  className={`px-3 py-1 text-[13px] rounded-md transition-colors ${
                    settings.fontSize === opt.value
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          }
        />
      </SettingsCard>
    </div>
  );
}
