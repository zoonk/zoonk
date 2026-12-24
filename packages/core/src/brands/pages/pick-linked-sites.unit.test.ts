import { describe, expect, it } from "vitest";
import { pickLinkedSites } from "./pick-linked-sites";

function pick(...links: string[]) {
  return pickLinkedSites({ home: "https://www.emberandclay.example/", links });
}

describe(pickLinkedSites, () => {
  it("finds the company's own help center and shop, whole, whichever page is linked", () => {
    expect(
      pick(
        "https://emberandclay.example/kilns",
        "https://help.emberandclay.example/en/articles/12-first-firing",
        "https://shop.emberandclay.example/cart",
      ),
    ).toStrictEqual(["https://help.emberandclay.example/", "https://shop.emberandclay.example/"]);
  });

  it("finds one kept on the site itself, in the language it's linked in", () => {
    expect(pick("https://www.emberandclay.example/de/hilfe/ofen?from=menu")).toStrictEqual([
      "https://www.emberandclay.example/de/hilfe",
    ]);
  });

  it("finds one kept at a host for help centers, when the company has none of its own", () => {
    const hosted = "https://emberandclay.zendesk.com/hc/en-us/categories/3";

    expect(pick(hosted)).toStrictEqual(["https://emberandclay.zendesk.com/"]);

    expect(pick(hosted, "https://docs.emberandclay.example/start")).toStrictEqual([
      "https://docs.emberandclay.example/",
    ]);
  });

  it("never offers someone else's site or a page that only mentions help", () => {
    expect(
      pick(
        "https://help.kilnmaker.example/",
        "https://emberandclay.example/blog/help-your-kiln-last",
      ),
    ).toStrictEqual([]);
  });
});
