"use client";

import { useState } from "react";
import { cn } from "@workbench/ui/utils";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { useWritingStore, type OutlineItem } from "@/stores/writing-store";
import { useI18n } from "@/lib/i18n";
import {
  IconChevronRight,
  IconPlus,
  IconTrash,
  IconGripVertical,
  IconChevronUp,
  IconChevronDown,
  IconList,
} from "@tabler/icons-react";

function OutlineNode({
  item,
  selectedId,
  onSelect,
  onAdd,
  onRemove,
  onToggle,
  onMove,
  t,
}: {
  item: OutlineItem;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (parentId: string | null, title: string) => void;
  onRemove: (id: string) => void;
  onToggle: (id: string) => void;
  onMove: (id: string, dir: "up" | "down") => void;
  t: ReturnType<typeof useI18n>["writing"]["outline"];
}) {
  const isSelected = selectedId === item.id;
  const paddingLeft = (item.level - 1) * 16 + 8;

  return (
    <div>
      <div
        className={cn(
          "group flex items-center h-7 text-xs cursor-pointer rounded-sm mx-1 transition-colors",
          isSelected
            ? "bg-primary/10 text-primary"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
        style={{ paddingLeft }}
        onClick={() => onSelect(item.id)}
      >
        {item.children.length > 0 ? (
          <IconChevronRight
            className={cn(
              "h-3.5 w-3.5 shrink-0 mr-0.5 transition-transform",
              !item.collapsed && "rotate-90",
            )}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(item.id);
            }}
          />
        ) : (
          <span className="w-4 shrink-0 mr-0.5" />
        )}

        <span className="truncate flex-1 min-w-0">{item.title}</span>

        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 pr-1">
          <button
            className="p-0.5 hover:bg-accent-foreground/10 rounded"
            onClick={(e) => {
              e.stopPropagation();
              onMove(item.id, "up");
            }}
            title={t.moveUp}
          >
            <IconChevronUp className="h-3 w-3" />
          </button>
          <button
            className="p-0.5 hover:bg-accent-foreground/10 rounded"
            onClick={(e) => {
              e.stopPropagation();
              onMove(item.id, "down");
            }}
            title={t.moveDown}
          >
            <IconChevronDown className="h-3 w-3" />
          </button>
          <button
            className="p-0.5 hover:bg-accent-foreground/10 rounded"
            onClick={(e) => {
              e.stopPropagation();
              onAdd(item.id, t.newSection);
            }}
            title={t.addChild}
          >
            <IconPlus className="h-3 w-3" />
          </button>
          <button
            className="p-0.5 hover:bg-destructive/10 hover:text-destructive rounded"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(item.id);
            }}
            title={t.remove}
          >
            <IconTrash className="h-3 w-3" />
          </button>
        </div>
      </div>

      {!item.collapsed &&
        item.children.map((child) => (
          <OutlineNode
            key={child.id}
            item={child}
            selectedId={selectedId}
            onSelect={onSelect}
            onAdd={onAdd}
            onRemove={onRemove}
            onToggle={onToggle}
            onMove={onMove}
            t={t}
          />
        ))}
    </div>
  );
}

export function OutlinePanel() {
  const {
    selectedDocumentId,
    outline,
    selectedOutlineId,
    addOutlineItem,
    removeOutlineItem,
    toggleOutlineCollapse,
    selectOutlineItem,
    moveOutlineItem,
  } = useWritingStore();
  const t = useI18n().writing.outline;

  const [newItemTitle, setNewItemTitle] = useState("");
  const [showNewInput, setShowNewInput] = useState(false);

  const handleAddRoot = () => {
    if (!newItemTitle.trim()) return;
    addOutlineItem(null, newItemTitle.trim());
    setNewItemTitle("");
    setShowNewInput(false);
  };

  if (!selectedDocumentId) {
    return (
      <div className="flex h-full items-center justify-center px-4">
        <div className="text-center">
          <IconList className="h-8 w-8 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-xs text-muted-foreground">{t.noDocument}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 border-r border-border">
      <div className="flex items-center justify-between h-8 px-2 border-b border-border shrink-0">
        <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
          {t.outline}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-5 w-5"
          onClick={() => setShowNewInput(true)}
        >
          <IconPlus className="h-3 w-3" />
        </Button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto py-1">
        {outline.length === 0 && !showNewInput ? (
          <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
            <IconList className="h-6 w-6 text-muted-foreground/40 mb-1" />
            <p className="text-[11px] text-muted-foreground">
              {t.addHeadingsHint}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2 h-7 text-xs"
              onClick={() => setShowNewInput(true)}
            >
              <IconPlus className="h-3 w-3" />
              {t.addHeading}
            </Button>
          </div>
        ) : (
          <>
            {showNewInput && (
              <div className="flex items-center gap-1 px-2 py-1">
                <Input
                  className="h-7 text-xs"
                  placeholder={t.sectionTitle}
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddRoot();
                    if (e.key === "Escape") setShowNewInput(false);
                  }}
                  autoFocus
                />
                <Button
                  size="sm"
                  className="h-7 text-xs"
                  onClick={handleAddRoot}
                  disabled={!newItemTitle.trim()}
                >
                  {t.add}
                </Button>
              </div>
            )}

            {outline.map((item) => (
              <OutlineNode
                key={item.id}
                item={item}
                selectedId={selectedOutlineId}
                onSelect={selectOutlineItem}
                onAdd={addOutlineItem}
                onRemove={removeOutlineItem}
                onToggle={toggleOutlineCollapse}
                onMove={moveOutlineItem}
                t={t}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
