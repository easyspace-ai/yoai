"use client";

import { useEffect, useState } from "react";
import { IconCornerUpLeft, IconMouse, IconX } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import type { SourceMappingStatus } from "@/hooks/design/use-visual-edit-state";
import type { SelectedElement } from "@/lib/design/visual-edit/types";
import { SourceMappingBanner } from "@/components/design/visual-edit/source-mapping-banner";
import { PropertyEditors } from "@/components/design/visual-edit/property-editors";
import { PendingChangesFooter } from "@/components/design/visual-edit/pending-changes-footer";

interface DesignVisualEditPanelProps {
  selectedElement: SelectedElement | null;
  bridgeReady: boolean;
  sourceMappingStatus: SourceMappingStatus;
  sourceMappingError?: string | null;
  hasPendingChanges: boolean;
  isSaving: boolean;
  onSelectParent: () => void;
  onDeselect: () => void;
  onApplyLiveText: (text: string) => void;
  onApplyLiveStyle: (property: string, value: string) => void;
  onDiscard: () => void;
  onSave: () => void;
  onEnableSourceMapping: () => void;
}

function isBusy(status: SourceMappingStatus) {
  return status === "enabling" || status === "restarting" || status === "reconnecting";
}

function resolveTextBlockedMessage(el: SelectedElement) {
  return el.isCompositeText
    ? "This container merges multiple fields. Click a single line of text, or edit data/query in Chat."
    : "This text comes from data or React props, not static JSX. Edit the SQL query or use Chat.";
}

function PanelToolbar({
  selectedElement,
  onSelectParent,
  onDeselect,
}: {
  selectedElement: SelectedElement | null;
  onSelectParent: () => void;
  onDeselect: () => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border/80 px-3 py-2">
      <div className="flex items-center gap-2 text-xs font-medium">
        <IconMouse className="h-3.5 w-3.5 text-primary" />
        Design
      </div>
      {selectedElement && (
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onSelectParent} title="Select parent">
            <IconCornerUpLeft className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onDeselect} title="Deselect">
            <IconX className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}

function EmptySelectionState() {
  return (
    <div className="mt-8 space-y-2 text-center">
      <IconMouse className="mx-auto h-8 w-8 text-muted-foreground/60" />
      <p className="text-sm font-medium">Select an element</p>
      <p className="text-xs text-muted-foreground">
        Click any element in the preview to edit its properties.
      </p>
    </div>
  );
}

function ElementContent({
  selectedElement,
  sourceMappingStatus,
  sourceMappingError,
  busy,
  showText,
  textBlocked,
  text,
  color,
  fontSize,
  padding,
  onTextChange,
  onColorChange,
  onFontSizeChange,
  onPaddingChange,
  onEnableSourceMapping,
}: {
  selectedElement: SelectedElement;
  sourceMappingStatus: SourceMappingStatus;
  sourceMappingError: string | null;
  busy: boolean;
  showText: boolean;
  textBlocked: boolean;
  text: string;
  color: string;
  fontSize: string;
  padding: string;
  onTextChange: (v: string) => void;
  onColorChange: (v: string) => void;
  onFontSizeChange: (v: string) => void;
  onPaddingChange: (v: string) => void;
  onEnableSourceMapping: () => void;
}) {
  const showBanner = sourceMappingStatus === "missing" || busy || Boolean(sourceMappingError);
  return (
    <div className="space-y-4">
      {showBanner && (
        <SourceMappingBanner
          selectedElement={selectedElement}
          status={sourceMappingStatus}
          error={sourceMappingError}
          busy={busy}
          onEnableSourceMapping={onEnableSourceMapping}
        />
      )}
      {textBlocked && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10px] text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {resolveTextBlockedMessage(selectedElement)}
        </p>
      )}
      <PropertyEditors
        text={text}
        color={color}
        fontSize={fontSize}
        padding={padding}
        showText={showText}
        textBlocked={textBlocked}
        onTextChange={onTextChange}
        onColorChange={onColorChange}
        onFontSizeChange={onFontSizeChange}
        onPaddingChange={onPaddingChange}
      />
    </div>
  );
}

function useElementEditState(selectedElement: SelectedElement | null) {
  const [text, setText] = useState("");
  const [color, setColor] = useState("");
  const [fontSize, setFontSize] = useState("");
  const [padding, setPadding] = useState("");
  useEffect(() => {
    if (!selectedElement) {
      setText("");
      setColor("");
      setFontSize("");
      setPadding("");
      return;
    }
    const cs = selectedElement.computedStyles;
    setText(selectedElement.textContent);
    setColor(cs.color);
    setFontSize(cs.fontSize);
    setPadding(cs.paddingTop);
  }, [selectedElement]);
  return { text, setText, color, setColor, fontSize, setFontSize, padding, setPadding };
}

export function DesignVisualEditPanel({
  selectedElement,
  bridgeReady,
  sourceMappingStatus,
  sourceMappingError = null,
  hasPendingChanges,
  isSaving,
  onSelectParent,
  onDeselect,
  onApplyLiveText,
  onApplyLiveStyle,
  onDiscard,
  onSave,
  onEnableSourceMapping,
}: DesignVisualEditPanelProps) {
  const { text, setText, color, setColor, fontSize, setFontSize, padding, setPadding } =
    useElementEditState(selectedElement);
  const busy = isBusy(sourceMappingStatus);
  const showText = Boolean(selectedElement?.isTextElement || selectedElement?.textContent);
  const textBlocked = Boolean(
    selectedElement?.isCompositeText || selectedElement?.canDirectSaveText === false,
  );
  const handleSaveClick = () => {
    if (selectedElement && !selectedElement.sourceLocation && !busy) {
      void onEnableSourceMapping();
      return;
    }
    void onSave();
  };
  const applyText = (v: string) => {
    setText(v);
    onApplyLiveText(v);
  };
  const applyColor = (v: string) => {
    setColor(v);
    onApplyLiveStyle("color", v);
  };
  const applyFontSize = (v: string) => {
    setFontSize(v);
    onApplyLiveStyle("fontSize", v);
  };
  const applyPadding = (v: string) => {
    setPadding(v);
    onApplyLiveStyle("paddingTop", v);
  };
  return (
    <div className="flex h-full min-h-0 w-72 shrink-0 flex-col border-l border-border/80 bg-background">
      <PanelToolbar
        selectedElement={selectedElement}
        onSelectParent={onSelectParent}
        onDeselect={onDeselect}
      />
      <div className="flex-1 overflow-y-auto p-3">
        {!bridgeReady && !selectedElement && (
          <p className="text-xs text-muted-foreground">Connecting to preview bridge…</p>
        )}
        {selectedElement === null ? (
          <EmptySelectionState />
        ) : (
          <ElementContent
            selectedElement={selectedElement}
            sourceMappingStatus={sourceMappingStatus}
            sourceMappingError={sourceMappingError}
            busy={busy}
            showText={showText}
            textBlocked={textBlocked}
            text={text}
            color={color}
            fontSize={fontSize}
            padding={padding}
            onTextChange={applyText}
            onColorChange={applyColor}
            onFontSizeChange={applyFontSize}
            onPaddingChange={applyPadding}
            onEnableSourceMapping={onEnableSourceMapping}
          />
        )}
      </div>
      {hasPendingChanges && (
        <PendingChangesFooter
          isSaving={isSaving}
          busy={busy}
          onDiscard={onDiscard}
          onSave={handleSaveClick}
        />
      )}
    </div>
  );
}
