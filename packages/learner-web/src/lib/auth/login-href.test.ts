import { describe, expect, it } from "vitest";
import { getLoginPath, loginHref } from "./login-href";

function readNext(path: string): string | null {
  return new URL(path, "https://zoonk.test").searchParams.get("next");
}

describe(getLoginPath, () => {
  it("opens the login in the learner's language and comes back to the page in it", () => {
    expect(getLoginPath({ locale: "en", next: "/plan" })).toBe("/login?next=%2Fplan");
    expect(getLoginPath({ locale: "pt", next: "/plan" })).toBe("/pt/login?next=%2Fpt%2Fplan");
    expect(getLoginPath({ locale: "es", next: "/plan" })).toBe("/es/login?next=%2Fes%2Fplan");
  });

  it("keeps the page's own query whole inside `next`", () => {
    const device = getLoginPath({
      locale: "pt",
      next: { pathname: "/device", query: { user_code: "AB CD&x=1" } },
    });

    expect(readNext(device)).toBe("/pt/device?user_code=AB+CD%26x%3D1");

    const session = getLoginPath({
      locale: "en",
      next: { pathname: "/session", query: { block: "b1", day: ["1", "2"] } },
    });

    expect(readNext(session)).toBe("/session?block=b1&day=1&day=2");

    const current = getLoginPath({
      locale: "de",
      next: { pathname: "/mock/b1", query: "session=s1&block=b2" },
    });

    expect(readNext(current)).toBe("/de/mock/b1?session=s1&block=b2");
  });

  it("leaves `next` out when there's no page to come back to", () => {
    expect(getLoginPath({ locale: "en" })).toBe("/login");
    expect(getLoginPath({ locale: "fr" })).toBe("/fr/login");

    expect(getLoginPath({ locale: "en", next: { pathname: "/session", query: "" } })).toBe(
      "/login?next=%2Fsession",
    );
  });
});

describe(loginHref, () => {
  it("gives `redirect` the unprefixed login with a localized `next`", () => {
    expect(loginHref({ locale: "pt", next: "/start/course/c1?minutes=10" })).toStrictEqual({
      pathname: "/login",
      query: { next: "/pt/start/course/c1?minutes=10" },
    });
  });
});
