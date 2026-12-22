import { describe, expect, it } from "vitest";
import { withoutTranslations } from "./translations";

const base = "https://help.halden.example";

function keep(paths: string[], language = "en") {
  const addresses = [base, ...paths.map((path) => base + path)];

  return withoutTranslations({ addresses, among: addresses, base, language })
    .slice(1)
    .map((url) => url.slice(base.length));
}

describe(withoutTranslations, () => {
  it("keeps the company's language where every page names one, whatever each page is called", () => {
    expect(
      keep(["/hc/en-us/articles/1-chain", "/hc/fr/articles/1-chaine", "/hc/pt-br/articles/1"]),
    ).toStrictEqual(["/hc/en-us/articles/1-chain"]);

    expect(keep(["/en/chain", "/pt/corrente"], "pt")).toStrictEqual(["/pt/corrente"]);
  });

  it("drops translations beside pages that name no language", () => {
    expect(keep(["/chain", "/brakes", "/fr/chain", "/zh-CN/anything"])).toStrictEqual([
      "/chain",
      "/brakes",
    ]);
  });

  it("keeps a section that only looks like a language", () => {
    const paths = ["/hr/holidays", "/it/laptops", "/it"];

    expect(keep(paths)).toStrictEqual(paths);
  });

  it("keeps everything when the site has nothing in the company's language", () => {
    const paths = ["/de/kette", "/fr/chaine"];

    expect(keep(paths)).toStrictEqual(paths);
  });
});
