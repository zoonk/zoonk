import { getSessionCookieName } from "@zoonk/auth/cookies";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { getPersonPathname } from "./person-path";

function requestWith(cookie?: string) {
  return new NextRequest("https://www.zoonk.com/@lena", { headers: cookie ? { cookie } : {} });
}

const VISITOR = requestWith();
const READER = requestWith(`${getSessionCookieName({ secure: true })}=token`);

describe(getPersonPathname, () => {
  it.each([
    ["/en/@lena", "/en/people/lena"],
    ["/pt/@Lena_B/projects", "/pt/people/lena_b/projects"],
    ["/en/page", "/en/readers/me"],
    ["/en/page/skills/1", "/en/readers/me/skills/1"],
    ["/en/page/domain", null],
    ["/en/b/lena", null],
    ["/en/pages", null],
  ])("sends a visitor from %s to %s", (resolved, expected) => {
    expect(getPersonPathname(resolved, VISITOR)).toBe(expected);
  });

  it("never gives a kept page to somebody whose own things could be on it", () => {
    expect(getPersonPathname("/en/@lena/skills/1", READER)).toBe("/en/readers/lena/skills/1");
    expect(getPersonPathname("/en/@lena/share-card", READER)).toBe("/en/people/lena/share-card");
  });
});
