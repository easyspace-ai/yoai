"use client";

import { SettingsNav } from "@/components/settings/SettingsNav";
import { GeneralSection } from "@/components/settings/GeneralSection";
import { AIModelSection } from "@/components/settings/AIModelSection";
import { SkillsSection } from "@/components/settings/SkillsSection";
import { AppearanceSection } from "@/components/settings/AppearanceSection";
import { useSettingsStore } from "@/stores/settings-store";

export default function SettingsPage() {
  const category = useSettingsStore((s) => s.category);

  return (
    <div className="flex h-full min-h-0">
      {/* Left navigation sidebar */}
      <aside className="w-52 shrink-0 border-r border-border bg-sidebar/50 flex flex-col">
        <div className="shrink-0 px-3 pt-4 pb-2">
          <h1 className="text-sm font-semibold text-foreground">Settings</h1>
        </div>
        <SettingsNav className="flex-1 min-h-0 overflow-y-auto" />
        <div className="shrink-0 border-t border-border/60 p-3">
          <p className="text-[11px] text-muted-foreground">
            Workbench v0.1.0
          </p>
        </div>
      </aside>

      {/* Right content area */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-8 py-8">
          {category === "general" && <GeneralSection />}
          {category === "ai-model" && <AIModelSection />}
          {category === "skills" && <SkillsSection />}
          {category === "appearance" && <AppearanceSection />}
          {category === "shortcuts" && <ShortcutsSection />}
        </div>
      </div>
    </div>
  );
}

/** Placeholder shortcuts section */
function ShortcutsSection() {
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-xl border border-border bg-card/60 shadow-sm p-6">
        <h2 className="text-sm font-semibold text-foreground mb-4">
          Keyboard Shortcuts
        </h2>
        <div className="space-y-3">
          {[
            { keys: "⌘K / Ctrl+K", description: "Open command palette" },
            { keys: "⌘P / Ctrl+P", description: "Quick open panel" },
            { keys: "⌘W / Ctrl+W", description: "Close current panel" },
            { keys: "⌘, / Ctrl+,", description: "Open settings" },
          ].map((shortcut) => (
            <div
              key={shortcut.keys}
              className="flex items-center justify-between py-2"
            >
              <span className="text-[13px] text-foreground">
                {shortcut.description}
              </span>
              <kbd className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                {shortcut.keys}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
