import { afterEach, describe, expect, it, vi } from "vitest";

/** tg.ts reads the bridge once on import, so each case loads it afresh. */
async function load(webApp: object | undefined): Promise<typeof import("../src/lib/tg")> {
  vi.resetModules();
  vi.stubGlobal("window", { Telegram: webApp && { WebApp: webApp } });
  return import("../src/lib/tg");
}

afterEach(() => vi.unstubAllGlobals());

describe("tgOpenLink", () => {
  const url = "https://example.com/a";

  it("hands the link to Telegram in the Mini App", async () => {
    const openLink = vi.fn();
    const { tgOpenLink } = await load({ initData: "x", openLink });
    expect(tgOpenLink(url)).toBe(true);
    expect(openLink.mock.calls).toEqual([[url]]);
  });

  it("leaves the link to the browser on the website", async () => {
    const openLink = vi.fn();
    const { tgOpenLink } = await load({ initData: "", openLink });
    expect(tgOpenLink(url)).toBe(false);
    expect(openLink).not.toHaveBeenCalled();
  });

  it("leaves the link to the browser when the client cannot open it", async () => {
    const { tgOpenLink } = await load({
      initData: "x",
      openLink: () => {
        throw new Error("unsupported");
      },
    });
    expect(tgOpenLink(url)).toBe(false);
  });
});
