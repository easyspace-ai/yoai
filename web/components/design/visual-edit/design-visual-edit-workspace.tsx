"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { IconLoader, IconRefresh, IconWorld, IconEye, IconMouse } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { DesignBrowserToolbar } from "@/components/design/design-browser-toolbar";
import { DesignVisualEditPanel } from "@/components/design/visual-edit/design-visual-edit-panel";
import { useDesignProjectAdapter } from "@/hooks/design/use-design-project-adapter";
import { useVisualEdit, type SourceMappingStatus } from "@/hooks/design/use-visual-edit";
import { parsePreviewOrigin } from "@/lib/design/preview-iframe-bridge";

function PreviewEmptyState({
  loading,
  status,
  message,
  onRetry,
}: {
  loading: boolean;
  status: string;
  message: string | null;
  onRetry: () => void;
}) {
  let title = "Preview not ready";
  if (loading) title = "Starting preview…";
  else if (status === "creating") title = "Scaffolding project…";

  let detail = "Start the dev server to load the browser preview.";
  if (message) detail = message;
  else if (status === "creating") detail = "Files and dev server are still being prepared.";

  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground p-6">
      {loading ? (
        <IconLoader className="h-8 w-8 animate-spin" />
      ) : (
        <IconWorld className="h-10 w-10 opacity-30" />
      )}
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="max-w-md text-xs text-center">{detail}</p>
      <Button variant="outline" size="sm" className="gap-1" onClick={onRetry}>
        <IconRefresh className="h-3.5 w-3.5" />
        Restart preview
      </Button>
    </div>
  );
}

export const DesignVisualEditWorkspace = memo(function DesignVisualEditWorkspace() {
  const { projectId, workspaceId, previewUrl, preview } = useDesignProjectAdapter();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeSrc, setIframeSrc] = useState(previewUrl);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(false);

  const previewOrigin = previewUrl ? parsePreviewOrigin(previewUrl) : null;

  const visualEdit = useVisualEdit({
    iframeRef,
    projectId,
    workspaceId,
    previewUrl,
    previewOrigin,
    active,
  });

  const refresh = useCallback(() => {
    setLoading(true);
    const next = previewUrl.includes("?")
      ? `${previewUrl}&t=${Date.now()}`
      : `${previewUrl}?t=${Date.now()}`;
    setIframeSrc(next);
  }, [previewUrl]);

  useEffect(() => {
    setIframeSrc(`${previewUrl}${previewUrl.includes("?") ? "&" : "?"}t=${Date.now()}`);
    setLoading(true);
  }, [previewUrl]);

  const handleIframeLoad = useCallback(() => {
    setLoading(false);
  }, []);

  if (!preview.ready) {
    return (
      <PreviewEmptyState
        loading={preview.loading}
        status={preview.status}
        message={preview.message}
        onRetry={() => {
          void preview.ensurePreview();
        }}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="flex flex-col flex-1 min-h-0 min-w-0">
        <div className="flex items-center gap-2 h-8 px-2 border-b border-border shrink-0">
          <DesignBrowserToolbar previewUrl={previewUrl} onRefresh={refresh} />
          <div className="w-px h-4 bg-border" />
          <Button
            variant={active ? "default" : "ghost"}
            size="sm"
            className="h-6 gap-1 text-xs shrink-0"
            onClick={() => setActive((v) => !v)}
            title="Toggle Visual Edit"
          >
            {active ? (
              <IconEye className="h-3.5 w-3.5" />
            ) : (
              <IconMouse className="h-3.5 w-3.5" />
            )}
            {active ? "Browsing" : "Design"}
          </Button>
        </div>
        <div className="relative flex-1 min-h-0 bg-muted/30">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60">
              <IconLoader className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}
          <iframe
            ref={iframeRef}
            title="Design preview"
            src={iframeSrc}
            onLoad={handleIframeLoad}
            className="h-full w-full border-0 bg-background"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
          />
        </div>
      </div>
      {active && (
        <DesignVisualEditPanel
          selectedElement={visualEdit.selectedElement}
          bridgeReady={visualEdit.bridgeReady}
          sourceMappingStatus={visualEdit.sourceMappingStatus}
          sourceMappingError={visualEdit.sourceMappingError}
          hasPendingChanges={visualEdit.hasPendingChanges}
          isSaving={visualEdit.isSaving}
          onSelectParent={visualEdit.selectParent}
          onDeselect={visualEdit.deselectElement}
          onApplyLiveText={visualEdit.applyLiveText}
          onApplyLiveStyle={visualEdit.applyLiveStyle}
          onDiscard={visualEdit.discardChanges}
          onSave={() => void visualEdit.directSave()}
          onEnableSourceMapping={() => void visualEdit.enableSourceMapping()}
        />
      )}
    </div>
  );
});
