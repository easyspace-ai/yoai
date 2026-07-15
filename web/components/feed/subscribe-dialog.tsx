"use client";

import { useState, useRef } from "react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { useFeedStore } from "@/stores/feed-store";
import { feedApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { IconX, IconRss, IconUpload, IconFileText, IconCheck } from "@tabler/icons-react";

export function SubscribeDialog() {
  const { subscribeOpen, setSubscribeOpen, addSource, loadSources } = useFeedStore();
  const t = useI18n().feed.subscribeDialog;
  const [tab, setTab] = useState<"url" | "opml">("url");
  const [url, setUrl] = useState("");
  const [folder, setFolder] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    imported: number;
    failed: number;
    total: number;
    errors?: string[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!subscribeOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setLoading(true);
    setError("");
    try {
      await addSource(url.trim(), folder.trim() || undefined);
      setUrl("");
      setFolder("");
    } catch {
      setError(t.failedToAdd);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setFile(f);
      setImportResult(null);
    }
  };

  const handleImport = async () => {
    if (!file) return;
    setImporting(true);
    try {
      const result = await feedApi.importOPML(file);
      setImportResult(result);
      loadSources();
    } catch {
      setImportResult({ imported: 0, failed: 1, total: 1, errors: [t.importFailed] });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20">
      <div className="w-96 bg-popover border border-border rounded-lg shadow-xl">
        <div className="flex items-center px-4 h-10 border-b border-border">
          <div className="flex items-center gap-1 flex-1">
            <button
              className={`px-2 py-1 text-xs rounded transition-colors ${
                tab === "url"
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setTab("url")}
            >
              <IconRss className="h-3.5 w-3.5 inline mr-1" />
              {t.addUrl}
            </button>
            <button
              className={`px-2 py-1 text-xs rounded transition-colors ${
                tab === "opml"
                  ? "bg-primary/10 text-primary font-medium"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              onClick={() => setTab("opml")}
            >
              <IconUpload className="h-3.5 w-3.5 inline mr-1" />
              {t.importOpml}
            </button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            onClick={() => {
              setSubscribeOpen(false);
              setUrl("");
              setFile(null);
              setImportResult(null);
            }}
          >
            <IconX className="h-3.5 w-3.5" />
          </Button>
        </div>

        {tab === "url" && (
          <form onSubmit={handleSubmit} className="px-4 py-4 space-y-3">
            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                {t.feedUrl}
              </label>
              <Input
                type="url"
                placeholder={t.feedUrlPlaceholder}
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="h-8 text-sm"
                autoFocus
                required
              />
              <p
                className="text-[10px] text-muted-foreground/60"
                dangerouslySetInnerHTML={{ __html: t.feedUrlDesc }}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                {t.folder}
              </label>
              <Input
                type="text"
                placeholder={t.folderPlaceholder}
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            {error && (
              <p className="text-xs text-destructive">{error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                className="h-8"
                onClick={() => setSubscribeOpen(false)}
              >
                {t.cancel}
              </Button>
              <Button
                size="sm"
                type="submit"
                className="h-8"
                disabled={loading || !url.trim()}
              >
                {loading ? t.adding : t.subscribe}
              </Button>
            </div>
          </form>
        )}

        {tab === "opml" && (
          <div className="px-4 py-4 space-y-3">
            {importResult ? (
              <div className="text-center py-4">
                <IconCheck className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-medium">
                  {t.importedCount
                    .replace("{imported}", String(importResult.imported))
                    .replace("{total}", String(importResult.total))}
                </p>
                {importResult.failed > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">
                    {t.failedCount.replace("{count}", String(importResult.failed))}
                  </p>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 h-8"
                  onClick={() => {
                    setImportResult(null);
                    setFile(null);
                    setSubscribeOpen(false);
                  }}
                >
                  {t.done}
                </Button>
              </div>
            ) : (
              <>
                <div
                  className="border-2 border-dashed border-border rounded-lg p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
                  onClick={() => fileRef.current?.click()}
                >
                  <IconUpload className="h-6 w-6 text-muted-foreground mx-auto mb-1" />
                  <p className="text-xs text-muted-foreground">
                    {file ? file.name : t.clickToSelectFile}
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".opml,.xml"
                    className="hidden"
                    onChange={handleFileChange}
                  />
                </div>

                {file && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-muted rounded-md">
                    <IconFileText className="h-4 w-4 text-muted-foreground" />
                    <span className="text-xs truncate flex-1">{file.name}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {(file.size / 1024).toFixed(1)} KB
                    </span>
                  </div>
                )}

                {importing && (
                  <p className="text-xs text-muted-foreground text-center">
                    {t.importingFeeds}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => setSubscribeOpen(false)}
                  >
                    {t.cancel}
                  </Button>
                  <Button
                    size="sm"
                    className="h-8"
                    onClick={handleImport}
                    disabled={!file || importing}
                  >
                    {importing ? t.importing : t.import}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
