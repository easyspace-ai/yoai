"use client";

import { useCallback, useState } from "react";
import { IconX, IconCheck, IconPalette } from "@tabler/icons-react";
import { Button } from "@workbench/ui/button";
import { Input } from "@workbench/ui/input";
import { useDockviewStore } from "@/lib/layout/dockview-store";

type WizardData = {
  workspaceName: string;
};

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center justify-center gap-2">
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={`h-2 w-2 rounded-full transition-colors ${
            i === current ? "bg-primary" : i < current ? "bg-primary/50" : "bg-muted"
          }`}
        />
      ))}
    </div>
  );
}

export default function DesignSetupPage() {
  const [step, setStep] = useState(0);
  const [workspaceName, setWorkspaceName] = useState("Design Workspace");
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const navigateToDesign = useDockviewStore((s) => s.setActivePanel);

  const canAdvance = step === 0 ? workspaceName.trim() !== "" : true;

  const handleSubmit = useCallback(async () => {
    setSubmitting(true);
    try {
      // Future: call completeDesignOnboarding API
      setCompleted(true);
    } catch {
      // ignore
    } finally {
      setSubmitting(false);
    }
  }, []);

  const handleClose = () => {
    navigateToDesign("design");
  };

  if (completed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
        <div className="mx-auto max-w-md space-y-6 px-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <IconCheck className="h-7 w-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold">Design workspace ready</h1>
            <p className="text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{workspaceName.trim()}</span> is set up.
            </p>
          </div>
          <Button className="gap-2" onClick={handleClose}>
            <IconPalette className="h-4 w-4" />
            Open Design
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background">
      <div className="relative mx-auto w-full max-w-2xl px-6">
        <Button
          variant="ghost"
          size="sm"
          className="absolute -top-2 right-2 h-8 w-8 p-0"
          onClick={handleClose}
        >
          <IconX className="h-4 w-4" />
        </Button>

        <StepIndicator current={step} total={2} />

        <div className="mt-8">
          {step === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold">Set up your Design workspace</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Design workspaces host website projects with agent-driven editing and live preview.
                </p>
              </div>
              <div>
                <label className="text-sm font-medium" htmlFor="design-workspace-name">
                  Workspace name
                </label>
                <Input
                  id="design-workspace-name"
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  placeholder="Design Workspace"
                  className="mt-1"
                  autoFocus
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Sets up a design workspace with preview and editing tools.
                </p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-semibold">Review and create</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Confirm your workspace configuration.
                </p>
              </div>
              <div className="divide-y divide-border rounded-lg border border-border">
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-sm text-muted-foreground">Workspace</span>
                  <span className="text-sm font-medium">{workspaceName || "Design Workspace"}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-sm text-muted-foreground">Features</span>
                  <span className="text-sm font-medium">Preview, Code Editor, Templates</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between">
          <div>
            {step > 0 && (
              <Button variant="ghost" onClick={() => setStep((s) => s - 1)}>
                Back
              </Button>
            )}
          </div>
          <div>
            {step === 1 ? (
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? "Creating..." : "Create workspace"}
              </Button>
            ) : (
              <Button onClick={() => setStep((s) => s + 1)} disabled={!canAdvance}>
                Next
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
