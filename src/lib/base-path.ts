/// <reference types="vite/client" />
// The app can be mounted under a sub-path: an edge proxy strips the prefix before
// forwarding, so the server always serves root paths and only browser-facing URLs
// carry it. Vite sets import.meta.env.BASE_URL to the configured `base`: "/" at the
// root, "/app/" under the proxy (VITE_BASE_PATH=/app at build time). The server
// compiles this file too (through composer-attachments), where import.meta.env is
// absent — the optional chain keeps it on the root mount there.
const configured = (import.meta.env?.BASE_URL || "/") as string;

/** The mount prefix with a trailing slash, or "/" when the app is served at the root. */
export const BASE_PATH = configured === "/" ? "/" : configured.endsWith("/") ? configured : `${configured}/`;

function mountOf(base: string): string {
  if (base === "/") return "";
  return base.endsWith("/") ? base.slice(0, -1) : base;
}

/** The public mount the edge proxy gives this app: "/app" on whilo.onerall.com. The
 * running image builds with Vite base "/" because the proxy passes paths through
 * unstripped, so the mount is only visible in location.pathname, not import.meta.env. */
const RUNTIME_MOUNT = "/app";

function mountFromPathname(pathname: string): string {
  return pathname === RUNTIME_MOUNT || pathname.startsWith(`${RUNTIME_MOUNT}/`) ? RUNTIME_MOUNT : "";
}

/** The mount this page is served under: the build's base when it names one, else "/app"
 * detected from the current path, else "" for a root-hosted install. */
export function runtimeMount(): string {
  const built = mountOf(BASE_PATH);
  if (built) return built;
  const pathname = (globalThis as { window?: { location?: { pathname?: string } } }).window?.location?.pathname;
  if (!pathname) return "";
  return mountFromPathname(pathname);
}

/** A browser-facing path under the current mount: publicPath("/pair") is "/app/pair" on the
 * hosted app and "/pair" on a root install. Use for navigations and hrefs, never for fetch()
 * (API calls stay root paths; installBasePathFetch owns the build-base case). */
export function publicPath(path: string, mount: string = runtimeMount()): string {
  if (!mount || path === mount || path.startsWith(`${mount}/`)) return path;
  return mount + (path.startsWith("/") ? path : `/${path}`);
}

/** Prefix a same-origin absolute path ("/api/x" -> "/app/api/x"). Full URLs,
 * protocol-relative URLs and paths already carrying the prefix pass through. */
export function withBase(path: string, base: string = BASE_PATH): string {
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  const mount = mountOf(base);
  if (!mount) return path;
  if (path === mount || path.startsWith(`${mount}/`)) return path;
  return mount + path;
}

/** The path the client router should see: "/app/pair" -> "/pair" under the mount. The mount
 * comes from the build base, or from the path itself when the proxy passes "/app" through. */
export function routePath(pathname: string, base: string = BASE_PATH): string {
  const mount = mountOf(base) || mountFromPathname(pathname);
  if (!mount) return pathname;
  if (pathname === mount) return "/";
  if (pathname.startsWith(`${mount}/`)) return pathname.slice(mount.length) || "/";
  return pathname;
}

let installed = false;

/** Route every same-origin absolute-path fetch() through withBase, so call sites
 * keep writing root paths. A no-op at the root mount. */
export function installBasePathFetch(): void {
  if (installed || typeof globalThis.fetch !== "function") return;
  const original = globalThis.fetch;
  globalThis.fetch = function (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> {
    if (typeof input === "string") return original(withBase(input), init);
    return original(input, init);
  } as typeof fetch;
  installed = true;
}
