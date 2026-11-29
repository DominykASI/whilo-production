// Better Stack error monitoring over its Sentry-compatible envelope ingest.
// No-op unless BETTERSTACK_DSN (or SENTRY_DSN) is set, so dev and self-hosted
// deployments without the variable send nothing.
import { hostname } from "node:os";

interface ParsedDsn {
  key: string;
  endpoint: string;
}

let dsn: ParsedDsn | null | undefined;

function configuredDsn(): ParsedDsn | null {
  if (dsn !== undefined) return dsn;
  const raw = (process.env.BETTERSTACK_DSN || process.env.SENTRY_DSN || "").trim();
  dsn = parseDsn(raw);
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
  return crypto.randomUUID().replace(/-/g, "");
}

interface StackFrame {
  filename?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app: boolean;
}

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
  return frames.reverse();
}

export interface ServerErrorContext {
  /** Route or subsystem, e.g. "GET /api/bots". */
  where?: string;
  status?: number;
  extra?: Record<string, unknown>;
}

/** Fire-and-forget: resolves once the envelope POST settles or the 3s budget ends. */
export async function reportServerError(error: unknown, context: ServerErrorContext = {}): Promise<void> {
  const target = configuredDsn();
  if (!target) return;
  try {
    const err = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Unknown error");
    const id = eventId();
    const now = new Date().toISOString();
    const event = {
      event_id: id,
      timestamp: now,
      platform: "node",
      level: "error",
      logger: "whilo-server",
      server_name: hostname(),
      exception: {
        values: [{
          type: err.name || "Error",
          value: err.message,
          mechanism: { type: "generic", handled: context.status !== undefined },
          stacktrace: { frames: parseFrames(err.stack) },
        }],
      },
      tags: {
        ...(context.where ? { where: context.where } : {}),
        ...(context.status !== undefined ? { status: String(context.status) } : {}),
      },
      extra: context.extra,
    };
    const envelope =
      `${JSON.stringify({ event_id: id, sent_at: now, sdk: { name: "whilo-server" } })}\n` +
      `{"type":"event"}\n${JSON.stringify(event)}`;
    await fetch(target.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${target.key}, sentry_client=whilo-server`,
      },
      body: envelope,
      signal: AbortSignal.timeout(3_000),
    });
  } catch {
    // Reporting must never break the server it watches.
  }
}

let installed = false;

/**
 * Last-resort process reporting. An uncaughtException listener suppresses Node's default
 * exit, so the handler reports and then exits itself; unhandled rejections keep Node's
 * default "throw" mode, which lands here as an uncaughtException.
 */
export function installServerErrorReporting(): void {
  if (installed || !configuredDsn()) return;
  installed = true;
  process.on("uncaughtException", (error) => {
    void reportServerError(error, { where: "uncaughtException" }).finally(() => process.exit(1));
  });
}
