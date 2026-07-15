"use client";

import { ThemeProvider } from "@/components/theme-provider";
import { I18nProvider } from "@/lib/i18n";
import type { ReactNode } from "react";

/**
 * Root layout — providers only.
 * The actual shell (sidebar, dockview, status bar) is rendered by
 * WorkbenchDockviewLayout in main.tsx (Vite SPA entry).
 * This layout exists for the Next.js App Router compat layer.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <ThemeProvider>
        {children}
      </ThemeProvider>
    </I18nProvider>
  );
}
