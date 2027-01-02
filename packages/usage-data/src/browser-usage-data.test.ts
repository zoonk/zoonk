import { afterEach, describe, expect, it, vi } from "vitest";
import { rememberUsageDataChoice } from "./browser-usage-data";

async function rememberOn(hostname: string) {
  const set = vi.fn(async () => null);
  vi.stubGlobal("location", { hostname });
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("cookieStore", { set });
  await rememberUsageDataChoice(false);
  return set.mock.calls;
}

describe("a visitor's choice about being counted", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("holds on every site of ours, and never leaves a company's own", async () => {
    await expect(rememberOn("www.zoonk.com")).resolves.toMatchObject([
      [{ value: "off" }],
      [{ domain: "zoonk.com", value: "off" }],
    ]);

    const elsewhere = await rememberOn("learn.notzoonk.com");

    expect(elsewhere).toHaveLength(1);
    expect(elsewhere).not.toMatchObject([[{ domain: expect.anything() }]]);
  });
});
