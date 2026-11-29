// Better Stack error monitoring over its Sentry-compatible envelope ingest.
// No-op unless VITE_BETTERSTACK_DSN (or VITE_SENTRY_DSN) is set at build time, so dev
// and self-hosted builds without the variable ship nothing and send nothing.
import { appVersion } from "@/lib/app-links";

interface ParsedDsn {
  key: string;
  endpoint: string;
}

let dsn: ParsedDsn | null | undefined;

function configuredDsn(): ParsedDsn | null {
  if (dsn !== undefined) return dsn;
  const raw = (import.meta.env?.VITE_BETTERSTACK_DSN || import.meta.env?.VITE_SENTRY_DSN || "") as string;
  dsn = parseDsn(raw.trim());
  return dsn;
}

function parseDsn(raw: string): ParsedDsn | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const key = decodeURIComponent(url.username);
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "");
    if (!key || !projectId) return null;
    return { key, endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/` };
  } catch {
    return null;
  }
}

function eventId(): string {
  try {
    return crypto.randomUUID().replace(/-/g, "");
  } catch {
    return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  }
}

interface StackFrame {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app: boolean;
}

// "at name (https://host/app.js:12:34)" and "at https://host/app.js:12:34" both appear in stacks.
function parseFrames(stack: string | undefined): StackFrame[] | undefined {
  if (!stack) return undefined;
  const frames: StackFrame[] = [];
  for (const line of stack.split("\n")) {
    const match = /^\s*at\s+(?:(.*?)\s+\()?([^()\s]+):(\d+):(\d+)\)?\s*$/.exec(line);
    if (!match) continue;
    frames.push({
      function: match[1] || undefined,
      filename: match[2],
      lineno: Number(match[3]),
      colno: Number(match[4]),
      in_app: !match[2].includes("node_modules"),
    });
  }
  // Sentry reads frames oldest-first; Error.stack lists the throw site first.
  return frames.reverse();
}

export interface ErrorReportContext {
  /** Where it was caught: "boundary:panel", "boundary:page", "onerror", "unhandledrejection". */
  where?: string;
  handled?: boolean;
  extra?: Record<string, unknown>;
}

export function reportError(error: unknown, context: ErrorReportContext = {}): void {
  const target = configuredDsn();
  if (!target) return;
  try {
    const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Unknown error");
    const id = eventId();
    const now = new Date().toISOString();
    const event = {
      event_id: id,
      timestamp: now,
      platform: "javascript",
      level: "error",
      logger: "whilo-web",
      release: `whilo@${appVersion()}`,
      environment: (import.meta.env?.MODE as string | undefined) ?? "production",
      exception: {
        values: [{
          type: err.name || "Error",
          value: err.message,
          mechanism: { type: "generic", handled: context.handled !== false },
          stacktrace: { frames: parseFrames(err.stack) },
        }],
      },
      tags: context.where ? { where: context.where } : undefined,
      extra: context.extra,
    };
    const envelope =
      `${JSON.stringify({ event_id: id, sent_at: now, sdk: { name: "whilo-web", version: appVersion() } })}\n` +
      `{"type":"event"}\n${JSON.stringify(event)}`;
    void fetch(target.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${target.key}, sentry_client=whilo-web/${appVersion()}`,
      },
      body: envelope,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting must never break the app it watches.
  }
}

let installed = false;

/** Window-level last resort: uncaught errors and rejected promises. Safe to call more than once. */
export function initErrorReporting(): void {
  const target = globalThis.window;
  if (!target || installed || !configuredDsn()) return;
  installed = true;
  target.addEventListener("error", (event) => {
    reportError(event.error ?? event.message, {
      where: "onerror",
      handled: false,
      extra: { filename: event.filename, lineno: event.lineno, colno: event.colno },
    });
  });
  target.addEventListener("unhandledrejection", (event) => {
    reportError(event.reason, { where: "unhandledrejection", handled: false });
  });
}
