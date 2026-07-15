/**
 * SSE (Server-Sent Events) client for streaming Pi Agent events.
 * Uses fetch + ReadableStream for better control than EventSource.
 */

export type SSEEventType =
  | "connected"
  | "ready"
  | "event"
  | "error"
  | "done"
  | "user_message"
  | "assistant_message";

export interface SSEEvent {
  type: SSEEventType;
  data?: Record<string, unknown>;
}

export interface StreamOptions {
  url: string;
  onEvent: (event: SSEEvent) => void;
  onError?: (error: Error) => void;
  onDone?: () => void;
  signal?: AbortSignal;
}

const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const MAX_RECONNECT_ATTEMPTS = 5;

/**
 * Start an SSE stream. Returns an abort function to stop the stream.
 */
export function startStream(opts: StreamOptions): () => void {
  const abortController = new AbortController();
  let reconnectAttempts = 0;
  let reconnectDelay = INITIAL_RECONNECT_DELAY;
  let stopped = false;

  // If external signal is provided, forward it
  if (opts.signal) {
    opts.signal.addEventListener("abort", () => {
      stopped = true;
      abortController.abort();
    });
  }

  async function connect() {
    if (stopped) return;

    try {
      const response = await fetch(opts.url, {
        signal: AbortSignal.any([
          abortController.signal,
          ...(opts.signal ? [opts.signal] : []),
        ].filter(Boolean) as AbortSignal[]),
      });

      if (!response.ok) {
        throw new Error(`SSE connection failed: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error("ReadableStream not supported");
      }

      const decoder = new TextDecoder();
      let buffer = "";

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        // Keep the last incomplete line in buffer
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") {
              opts.onDone?.();
              return;
            }
            try {
              const event: SSEEvent = JSON.parse(data);
              opts.onEvent(event);
            } catch {
              // Skip malformed JSON
            }
          }
        }
      }

      // Flush remaining buffer
      if (buffer.startsWith("data: ")) {
        try {
          const event: SSEEvent = JSON.parse(buffer.slice(6));
          opts.onEvent(event);
        } catch {
          // skip
        }
      }

      // Stream ended normally
      opts.onDone?.();

    } catch (err) {
      if (stopped) return;

      const error = err instanceof Error ? err : new Error(String(err));
      opts.onError?.(error);

      // Reconnect with exponential backoff
      if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        reconnectAttempts++;
        console.log(
          `SSE reconnect attempt ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${reconnectDelay}ms`,
        );
        await sleep(reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY);
        connect();
      }
    }
  }

  // Start the connection
  connect();

  return () => {
    stopped = true;
    abortController.abort();
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
