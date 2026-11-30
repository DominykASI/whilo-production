// Typed failures for the dots data layer. Every fetcher resolves with real server data or rejects
// with a DotsDataError the UI can map to an empty/error state — never a mock, never a bare ApiError.
import { api, ApiError } from "@/state/api";

export type DotsDataErrorKind =
  /** fetch itself failed: offline, DNS, aborted, or a body that isn't JSON. */
  | "network"
  /** 401: the session is gone. */
  | "unauthorized"
  /** 403: signed in but not allowed (admin scope, someone else's private chat). */
  | "forbidden"
  /** 404: no such agent, thread, skill or document. */
  | "not-found"
  /** 409: a state conflict — bot limit, busy channel, quota. The server's message says which. */
  | "refused"
  /** 400/422 or a response that doesn't match the contract. */
  | "invalid"
  /** 503: the Cloud home is asleep or the feature is off on this install. */
  | "unavailable"
  /** 5xx and anything unmapped. */
  | "server";

export class DotsDataError extends Error {
  readonly kind: DotsDataErrorKind;
  readonly status: number | null;
  constructor(kind: DotsDataErrorKind, message: string, status: number | null = null, options?: ErrorOptions) {
    super(message, options);
    this.name = "DotsDataError";
    this.kind = kind;
    this.status = status;
  }
}

/** A 200 whose body lacks the fields the caller needs is a contract break, not data. */
export function invalidShape(what: string): DotsDataError {
  return new DotsDataError("invalid", `Unexpected ${what} response`, null);
}

export function toDotsDataError(error: unknown): DotsDataError {
  if (error instanceof DotsDataError) return error;
  if (error instanceof ApiError) {
    const kind: DotsDataErrorKind =
      error.status === 401 ? "unauthorized"
      : error.status === 403 ? "forbidden"
      : error.status === 404 ? "not-found"
      : error.status === 409 ? "refused"
      : error.status === 400 || error.status === 422 ? "invalid"
      : error.status === 503 ? "unavailable"
      : "server";
    return new DotsDataError(kind, error.message, error.status, { cause: error });
  }
  if (error instanceof TypeError) {
    return new DotsDataError("network", error.message || "Network request failed", null, { cause: error });
  }
  return new DotsDataError("server", error instanceof Error ? error.message : String(error), null, { cause: error });
}

type ApiInit = Parameters<typeof api>[1];

/** api() with dots-data error semantics: resolves the parsed JSON or throws DotsDataError. */
export async function dotsApi<T = unknown>(path: string, init?: ApiInit): Promise<T> {
  try {
    return await api<T>(path, init);
  } catch (error) {
    throw toDotsDataError(error);
  }
}
