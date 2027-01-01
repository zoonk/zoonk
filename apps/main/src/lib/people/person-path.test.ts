import { getSessionCookieName } from "@zoonk/auth/cookies";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { getPersonPathname } from "./person-path";

const SESSION = `${getSessionCookieName({ secure: true })}=token`;

function visit(path: string, cookie = "") {
  return new NextRequest(`https://www.zoonk.com${path}`, { headers: { cookie } });
}

describe(getPersonPathname, () => {
  it.each([
    ["/@lena", "/en/people/lena"],
    ["/en/@lena", "/en/people/lena"],
    ["/pt/@Lena_B/projects", "/pt/people/lena_b/projects"],
    ["/en/b/lena", null],
    ["/en/pages", null],
  ])("sends a visitor from %s to %s", (path, expected) => {
    expect(getPersonPathname(visit(path))).toBe(expected);
  });

  it("never gives a kept page to somebody whose own things could be on it", () => {
    expect(getPersonPathname(visit("/en/@lena/skills/1", SESSION))).toBe(
      "/en/readers/lena/skills/1",
    );

    expect(getPersonPathname(visit("/en/@lena/share-card", SESSION))).toBe(
      "/en/people/lena/share-card",
    );
  });
});
