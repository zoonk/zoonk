import { getSessionCookieName } from "@zoonk/auth/cookies";
import { LOCALE_COOKIE, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it, vi } from "vitest";
import { config } from "./proxy";

vi.mock("next-intl/middleware", () => ({ default: vi.fn() }));

/** Next allows no imports in `config`, so its languages and cookies are written out by hand. */
describe("What the proxy skips", () => {
  const written = JSON.stringify(config.matcher);

  it("names every language, wherever it lists them", () => {
    const lists = [...written.matchAll(/\b(?:[a-z]{2}\|){2,}[a-z]{2}\b/gu)].map(([list]) => list);

    expect(lists).toHaveLength(4);

    for (const list of lists) {
      expect(list.split("|").toSorted()).toStrictEqual(SUPPORTED_LOCALES.toSorted());
    }
  });

  it("names the cookies sign-in and the language picker write", () => {
    const names = [...written.matchAll(/"key":"(?<name>[^"]+)","type":"cookie"/gu)].map(
      ({ groups }) => groups?.name,
    );

    expect(names).toStrictEqual([
      getSessionCookieName({ secure: true }),
      getSessionCookieName({ secure: false }),
      LOCALE_COOKIE,
    ]);
  });
});
