"use client";

type DesignPPTPanelStubProps = {
  panelLabel: string;
};

/** Placeholder for Phase 5 PPT editor panels (slides / ppt tabs). */
export function DesignPPTPanelStub({ panelLabel }: DesignPPTPanelStubProps) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <div className="flex h-full flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <p className="font-medium text-foreground">{panelLabel}</p>
        <p>PPT editing is not available yet. Enable Phase 5 panels when project kind is ppt.</p>
      </div>
    </div>
  );
}
