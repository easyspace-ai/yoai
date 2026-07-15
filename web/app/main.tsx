import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import WorkbenchDockviewLayout from "@/components/layout/workbench-dockview-layout";
import { I18nProvider } from "@/lib/i18n";
import "./globals.css";
import "@xyflow/react/dist/style.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <WorkbenchDockviewLayout />
    </I18nProvider>
  </StrictMode>,
);
