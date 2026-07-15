"use client";

import { useState, useEffect } from "react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { useFeedStore } from "@/stores/feed-store";
import { useI18n } from "@/lib/i18n";
import { IconX, IconSettings } from "@tabler/icons-react";

export function SettingsModal() {
  const {
    settingsOpen,
    setSettingsOpen,
    rsshubBaseUrl,
    loadSettings,
    saveRsshubUrl,
  } = useFeedStore();
  const t = useI18n().feed.settingsModal;
  const [url, setUrl] = useState(rsshubBaseUrl);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (settingsOpen) {
      loadSettings();
    }
  }, [settingsOpen]);

  useEffect(() => {
    setUrl(rsshubBaseUrl);
  }, [rsshubBaseUrl]);

  if (!settingsOpen) return null;

  const handleSave = async () => {
    setSaving(true);
    await saveRsshubUrl(url.trim());
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <div className="w-96 bg-popover border border-border rounded-lg shadow-xl">
        <div className="flex items-center justify-between px-4 h-10 border-b border-border">
          <span className="text-sm font-medium flex items-center gap-2">
            <IconSettings className="h-4 w-4 text-primary" />
            {t.title}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => setSettingsOpen(false)}
          >
            <IconX className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="px-4 py-4 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
              {t.rsshubBaseUrl}
            </label>
            <Input
              type="url"
              placeholder="http://localhost:1200"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="h-8 text-sm"
            />
            <p
              className="text-[10px] text-muted-foreground/60"
              dangerouslySetInnerHTML={{ __html: t.rsshubDesc }}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8"
              onClick={() => setSettingsOpen(false)}
            >
              {t.cancel}
            </Button>
            <Button
              size="sm"
              className="h-8"
              onClick={handleSave}
              disabled={saving}
            >
              {saved ? t.saved : saving ? t.saving : t.save}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
