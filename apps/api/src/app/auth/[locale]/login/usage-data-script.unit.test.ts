import { runInNewContext } from "node:vm";
import { createLoginState } from "@zoonk/core/auth/ott-state";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { USAGE_DATA_SCRIPT } from "./usage-data-script";

function cookieWrittenAt(search: string): string {
  const document = { cookie: "" };
  runInNewContext(USAGE_DATA_SCRIPT, { URLSearchParams, document, location: { search } });

  return document.cookie;
}

function linkFromMain(usageData: string): string {
  const redirectTo = `https://zoonk.test/auth/callback?next=%2F&state=${createLoginState()}`;
  return `?${new URLSearchParams({ locale: "en", redirectTo, usageData }).toString()}`;
}

describe("the login page's usage-data script", () => {
  it("keeps a no for a year, and a yes only for the sign-in that follows", () => {
    expect(cookieWrittenAt("?locale=en&redirectTo=x&usageData=off")).toBe(
      "ZOONK_USAGE_DATA=off; path=/; max-age=31536000; samesite=lax",
    );

    expect(cookieWrittenAt(linkFromMain("on"))).toBe(
      "ZOONK_USAGE_DATA=on; path=/; max-age=900; samesite=lax",
    );
  });

  it("clears an earlier decision when the main app passed none, so it never stands in for consent", () => {
    const cleared = "ZOONK_USAGE_DATA=; path=/; max-age=0; samesite=lax";

    expect(cookieWrittenAt("?locale=en")).toBe(cleared);
    expect(cookieWrittenAt(linkFromMain("maybe"))).toBe(cleared);
  });

  it("records nothing on a link opened days after the main app made it, and still keeps its no", () => {
    vi.useFakeTimers({ now: Date.now() - 2 * MS_PER_DAY, toFake: ["Date"] });
    const yes = linkFromMain("on");
    const no = linkFromMain("off");
    vi.useRealTimers();

    expect(cookieWrittenAt(yes)).toContain("max-age=0");
    expect(cookieWrittenAt("?redirectTo=x&usageData=on")).toContain("max-age=0");
    expect(cookieWrittenAt(no)).toContain("ZOONK_USAGE_DATA=off");
  });
});
