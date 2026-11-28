// @vitest-environment happy-dom
import "./test-dom";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LoginSummary } from "../../../shared/logins";

// The store reaches server-only modules; this test only needs the section's own DOM.
vi.mock("@/state/store", () => ({
  api: vi.fn(),
  ApiError: class ApiError extends Error {},
  useStore: () => ({
    state: {
      bots: [{ id: "pepper", name: "Pepper" }, { id: "quill", name: "Quill" }],
      config: (globalThis as { __vaultConfig?: unknown }).__vaultConfig ?? null,
    },
    dispatch: vi.fn(),
  }),
}));
vi.mock("@/lib/use-owner-or-admin", () => ({
  useOwnerOrAdmin: () => (globalThis as { __vaultAdmin?: boolean }).__vaultAdmin !== false,
}));
vi.mock("@/lib/logins", () => ({
  listLogins: vi.fn(),
  addLogin: vi.fn(),
  deleteLogin: vi.fn(),
}));

const { listLogins, addLogin, deleteLogin } = await import("@/lib/logins");
const { VaultSection } = await import("./VaultSection");

const listLoginsMock = listLogins as unknown as ReturnType<typeof vi.fn>;
const addLoginMock = addLogin as unknown as ReturnType<typeof vi.fn>;
const deleteLoginMock = deleteLogin as unknown as ReturnType<typeof vi.fn>;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CARD_LOGIN: LoginSummary = {
  id: "l1", site: "example.com", hosts: ["example.com", "login.example.com"], exactHost: false,
  username: "alice@example.com", hasTotp: true, source: "card", bots: ["pepper"],
  createdAt: Date.now() - 86_400_000, lastUsedAt: Date.now() - 120_000,
};
const VAULT_LOGIN: LoginSummary = {
  id: "1password:v1:i1:example.com", site: "vault.example.com", hosts: ["vault.example.com"], exactHost: false,
  username: "vault-user", hasTotp: false, source: "1password", bots: "all", createdAt: Date.now() - 3_600_000,
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  listLoginsMock.mockReset();
  addLoginMock.mockReset();
  deleteLoginMock.mockReset();
  (globalThis as { __vaultAdmin?: boolean }).__vaultAdmin = true;
  (globalThis as { __vaultConfig?: unknown }).__vaultConfig = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function render() {
  await act(async () => root.render(createElement(VaultSection)));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}
const button = (label: string) => [...host.querySelectorAll("button")].find((candidate) => (candidate.getAttribute("aria-label") ?? candidate.textContent?.trim()) === label)!;
async function click(label: string) { await act(async () => button(label).click()); }

/** Sets a controlled input's value and fires the events React's change plugin listens to. `bun test`'s
 * happy-dom takes React's propertychange polyfill path (focusin, then keyup); vitest's takes `input`.
 * Firing all three is correct under either. */
async function enter(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("focusin", { bubbles: true }));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("keyup", { bubbles: true }));
  });
}
async function type(name: string, value: string) {
  await enter(host.querySelector<HTMLInputElement>(`input[name="${name}"]`)!, value);
}

describe("VaultSection", () => {
  it("lists saved logins by site, kind, username, source, access and dates — never a secret", async () => {
    listLoginsMock.mockResolvedValueOnce({ logins: [CARD_LOGIN, VAULT_LOGIN], onePassword: { connected: true } });
    await render();
    expect(listLoginsMock).toHaveBeenCalledTimes(1);
    const rows = [...host.querySelectorAll("[data-vault-row]")];
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain("example.com");
    expect(rows[0]!.textContent).toContain("alice@example.com");
    expect(rows[0]!.textContent).toContain("Login");
    expect(rows[0]!.textContent).toContain("Pepper");
    expect(rows[0]!.textContent).toContain("2FA");
    expect(rows[1]!.textContent).toContain("From 1Password");
    expect(host.textContent).not.toContain("password");
    expect(host.innerHTML).not.toContain("secret");
  });

  it("shows the empty state when the vault has nothing", async () => {
    listLoginsMock.mockResolvedValueOnce({ logins: [], onePassword: { connected: false } });
    await render();
    expect(host.textContent).toContain("No saved logins yet.");
  });

  it("filters rows by the search box", async () => {
    listLoginsMock.mockResolvedValueOnce({ logins: [CARD_LOGIN, VAULT_LOGIN], onePassword: { connected: false } });
    await render();
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    await enter(search, "vault");
    const rows = [...host.querySelectorAll("[data-vault-row]")];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain("vault.example.com");
  });

  it("deletes a login only after the two-step confirm", async () => {
    listLoginsMock.mockResolvedValue({ logins: [CARD_LOGIN], onePassword: { connected: false } });
    deleteLoginMock.mockResolvedValue(undefined);
    await render();
    await click("Delete example.com");
    expect(deleteLoginMock).not.toHaveBeenCalled();
    await click("Delete for good?");
    expect(deleteLoginMock).toHaveBeenCalledWith("l1");
  });

  it("offers no delete on a read-only 1Password row", async () => {
    listLoginsMock.mockResolvedValueOnce({ logins: [VAULT_LOGIN], onePassword: { connected: true } });
    await render();
    expect(host.querySelector("[data-vault-row]")!.querySelectorAll("button")).toHaveLength(0);
  });

  it("adds a login through the shared form and reloads", async () => {
    listLoginsMock.mockResolvedValue({ logins: [], onePassword: { connected: false } });
    addLoginMock.mockResolvedValue(CARD_LOGIN);
    await render();
    await click("Add login");
    await type("site", "accounts.example.com");
    await type("username", "alice@example.com");
    await type("password", "hunter2");
    const form = host.querySelector("[data-login-form]")!;
    await act(async () => { form.requestSubmit(); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(addLoginMock).toHaveBeenCalledWith("accounts.example.com", expect.objectContaining({ username: "alice@example.com", password: "hunter2" }), "all", false);
    expect(listLoginsMock).toHaveBeenCalledTimes(2);
  });

  it("shows the admin-only card to a non-admin", async () => {
    (globalThis as { __vaultAdmin?: boolean }).__vaultAdmin = false;
    await render();
    expect(listLoginsMock).not.toHaveBeenCalled();
    expect(host.querySelector("[data-vault]")).toBeNull();
    expect(host.textContent).toContain("admin");
  });
});
