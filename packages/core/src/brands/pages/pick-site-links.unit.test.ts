import { describe, expect, it } from "vitest";
import { pickSiteLinks } from "./pick-site-links";

const HOME = "https://www.emberandclay.example/";

function pick(...links: string[]) {
  return pickSiteLinks({ count: 3, home: HOME, links });
}

describe(pickSiteLinks, () => {
  it("takes the menu's first pages about what the company offers, each once", () => {
    expect(
      pick(
        HOME,
        "https://emberandclay.example/login",
        "https://emberandclay.example/kilns/wren",
        "https://emberandclay.example/kilns/wren?color=blue",
        "https://emberandclay.example/privacy-policy",
        "https://emberandclay.example/workshops",
        "https://emberandclay.example/catalog.pdf",
        "https://emberandclay.example/kiln-log",
        "https://emberandclay.example/heron",
      ),
    ).toStrictEqual([
      "https://emberandclay.example/kilns/wren",
      "https://emberandclay.example/workshops",
      "https://emberandclay.example/kiln-log",
    ]);
  });

  it("never leaves the site", () => {
    expect(pick("https://socialsquare.example/emberandclay")).toStrictEqual([]);
  });
});
