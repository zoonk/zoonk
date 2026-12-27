import { MAIN_URL } from "@zoonk/utils/url";
import { describe, expect, it } from "vitest";
import { getReturnAppUrl, isOnTheirWay, isSchoolsApp } from "./return-app";

describe(getReturnAppUrl, () => {
  it("goes back to the Zoonk app that started the sign-in", () => {
    expect(getReturnAppUrl("https://admin.zoonk.com/auth/callback?state=abc")).toBe(
      "https://admin.zoonk.com",
    );

    expect(
      getReturnAppUrl("https://zoonk-admin-git-learning-v2-zoonk.vercel.app/auth/callback"),
    ).toBe("https://zoonk-admin-git-learning-v2-zoonk.vercel.app");
  });

  it("goes to this environment's main app without a Zoonk app to go back to", () => {
    expect(getReturnAppUrl(null)).toBe(MAIN_URL);
    expect(getReturnAppUrl("not a url")).toBe(MAIN_URL);
    expect(getReturnAppUrl("https://zoonk.com.evil.example/auth/callback")).toBe(MAIN_URL);
    expect(getReturnAppUrl("data:text/html,hello")).toBe(MAIN_URL);
  });
});

describe(isSchoolsApp, () => {
  it("knows the schools app wherever it runs, and no other app", () => {
    const urls = [
      "https://schools.zoonk.com",
      "https://zoonk-schools-git-main-zoonk.vercel.app",
      "http://some-checkout.schools.zoonk.localhost:1355",
      "https://www.zoonk.com",
      "https://zoonk-admin-git-schools-zoonk.vercel.app",
    ];

    expect(urls.map((url) => isSchoolsApp(url))).toStrictEqual([true, true, true, false, false]);
  });
});

const toLogin = (next: string) =>
  `https://schools.zoonk.com/auth/callback?${new URLSearchParams({ next }).toString()}`;

describe(isOnTheirWay, () => {
  it("knows who came only to log in: whoever opens a school or was invited to one", () => {
    const pages = ["/pt/new?name=Aurora", "/new", "/pt/join", "/pt/today", "/newsletter"];

    expect(pages.map((page) => isOnTheirWay(toLogin(page)))).toStrictEqual([
      true,
      true,
      true,
      false,
      false,
    ]);

    expect(isOnTheirWay(null)).toBe(false);
  });
});
