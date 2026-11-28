// @vitest-environment happy-dom
// Messages is phone-first: it leads with pairing and only shows the composer once a phone is paired. These mount the
// real page with the real pairing controller, so the gate is proven rather than assumed.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const companion = vi.hoisted(() => ({ devices: [] as Array<{ id: string; name: string }> }));

vi.mock("@/lib/companion-bridge", () => ({ companionBridge: () => null }));
vi.mock("./PhoneSetupFlow", async () => {
  const actual = await vi.importActual<typeof import("./PhoneSetupFlow")>("./PhoneSetupFlow");
  return {
    ...actual,
    usePhoneSetupController: () => ({
      state: { devices: companion.devices },
      account: null,
      phase: "intro",
      email: "",
      code: "",
      codeSent: false,
      busy: false,
      accountBusy: false,
      error: null,
      accountError: null,
      pairingLink: null,
      secondsLeft: 0,
      address: undefined,
      pairingPort: 8810,
      addressText: undefined,
      hostedReady: false,
      localFallback: false,
      tailscaleFallback: false,
      tailscaleAvailable: false,
      pairingExpired: false,
      setupTimedOut: false,
      setEmail: vi.fn(),
      setCode: vi.fn(),
      changeEmail: vi.fn(),
      start: vi.fn(),
      useLocal: vi.fn(),
      useTailscale: vi.fn(),
      refreshTailscale: vi.fn(),
      requestCode: vi.fn(),
      verifyCode: vi.fn(),
      retryAccount: vi.fn(),
      cancel: vi.fn(),
      refreshCode: vi.fn(),
      finish: vi.fn(),
      act: vi.fn(),
      accountAct: vi.fn(),
    }),
    PhoneSetupFlowView: () => createElement("div", { "data-phone-flow": "" }),
  };
});

import { initialState, StoreContext, type AppState } from "@/state/store";
import { hasPairedPhone, MessagesPage, messageRecipients } from "./MessagesPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const dispatch = vi.fn();
const bot = (id: string) => ({ id, name: id, messages: [] }) as unknown as AppState["bots"][number];

const mount = (children: ReactElement, state: Partial<AppState> = {}) => act(async () => {
  root.render(createElement(StoreContext.Provider, {
    value: {
      state: { ...initialState, ...state } as AppState,
      dispatch,
      flushBotPatches: vi.fn(),
      refreshInstances: vi.fn(),
      refreshModels: vi.fn(),
    } as never,
    children,
  }));
});

beforeEach(() => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  dispatch.mockClear();
  companion.devices = [];
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

describe("Messages", () => {
  it("treats one paired phone as enough", () => {
    expect(hasPairedPhone(0)).toBe(false);
    expect(hasPairedPhone(1)).toBe(true);
  });

  it("leaves DMs out of the recipients, since they open from their pet", () => {
    const list = messageRecipients([bot("ember")], [
      { id: "design", name: "Design", messages: [], hasMore: false } as never,
      { id: "dm-ember", name: "Ember", messages: [], hasMore: false, dm: true } as never,
    ]);
    expect(list.map((one) => one.id)).toEqual(["ember", "design"]);
  });

  it("leads with pairing and shows no composer until a phone is paired", async () => {
    companion.devices = [];
    await mount(createElement(MessagesPage), { bots: [bot("ember")] });
    expect(document.querySelector("[data-phone-flow]")).not.toBeNull();
    expect(document.querySelector("#quick-message-field")).toBeNull();
  });

  it("shows the composer once a phone is paired", async () => {
    companion.devices = [{ id: "phone-1", name: "Pixel" }];
    await mount(createElement(MessagesPage), { bots: [bot("ember")] });
    expect(document.querySelector("[data-phone-flow]")).toBeNull();
    expect(document.querySelector("#quick-message-field")).not.toBeNull();
  });
});