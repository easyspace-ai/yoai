/** Origin of the design preview iframe (may differ from parent when API runs on another port). */
export function parsePreviewOrigin(previewUrl: string): string | null {
  try {
    return new URL(previewUrl, window.location.origin).origin;
  } catch {
    return null;
  }
}

/** Accept postMessage from the preview iframe (cross-origin safe). */
export function isPreviewIframeMessage(
  event: MessageEvent,
  iframeRef: React.RefObject<HTMLIFrameElement | null>,
  previewOrigin: string | null,
): boolean {
  const win = iframeRef.current?.contentWindow;
  if (win && event.source === win) return true;
  if (previewOrigin && event.origin === previewOrigin) return true;
  return false;
}
