"use client";

import { Input } from "@workbench/ui/input";

export function PropertyEditors({
  text,
  color,
  fontSize,
  padding,
  showText,
  textBlocked,
  onTextChange,
  onColorChange,
  onFontSizeChange,
  onPaddingChange,
}: {
  text: string;
  color: string;
  fontSize: string;
  padding: string;
  showText: boolean;
  textBlocked: boolean;
  onTextChange: (v: string) => void;
  onColorChange: (v: string) => void;
  onFontSizeChange: (v: string) => void;
  onPaddingChange: (v: string) => void;
}) {
  return (
    <>
      {showText && (
        <div className="space-y-1.5">
          <label className="text-xs font-medium">Text</label>
          <textarea
            className="flex min-h-[72px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            value={text}
            disabled={textBlocked}
            onChange={(e) => onTextChange(e.target.value)}
          />
        </div>
      )}
      <div className="space-y-1.5">
        <label className="text-xs font-medium">Color</label>
        <Input
          className="h-8 text-xs"
          value={color}
          onChange={(e) => onColorChange(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium">Font size</label>
        <Input
          className="h-8 text-xs"
          value={fontSize}
          onChange={(e) => onFontSizeChange(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium">Padding top</label>
        <Input
          className="h-8 text-xs"
          value={padding}
          onChange={(e) => onPaddingChange(e.target.value)}
        />
      </div>
    </>
  );
}
