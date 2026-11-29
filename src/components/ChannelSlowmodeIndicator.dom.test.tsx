// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/i18n", () => ({ t: (k: string, v?: any) => v ? `${k}:${JSON.stringify(v)}` : k }));

import { ChannelSlowmodeIndicator, slowmodeDurationLabel } from "./ChannelSlowmodeIndicator";

describe("ChannelSlowmodeIndicator", () => {
  it("renders nothing when slowmode disabled", () => {
    expect(renderToStaticMarkup(<ChannelSlowmodeIndicator group={{ slowmodeSeconds: 0 }} />)).toBe("");
    expect(renderToStaticMarkup(<ChannelSlowmodeIndicator group={{}} />)).toBe("");
  });

  it("renders indicator with formatted duration", () => {
    const html = renderToStaticMarkup(<ChannelSlowmodeIndicator group={{ slowmodeSeconds: 10 }} />);
    expect(html).toContain('data-testid="channel-slowmode-indicator"');
    expect(html).toContain("channelSlowmode.indicator");
    expect(html).toContain(slowmodeDurationLabel(10));
  });
});
