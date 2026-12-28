import { expect, test } from "vitest";
import { storeLanguages } from "./store-notes.mts";
import { type Picture, problems } from "./store-pictures.mts";

function finishedSet(): Picture[] {
  return storeLanguages("ios").flatMap((locale) => [
    ...[
      ["duo", "2007x2853"],
      ["ipad", "2064x2752"],
      ["iphone", "1206x2622"],
    ].flatMap(([device, size = ""]) =>
      Array.from({ length: 10 }, (_, index) => ({
        from: `${device}-${index}.png`,
        size,
        to: `screenshots/${locale}/${device}-${index}.png`,
      })),
    ),
    { from: "header.png", size: "3840x1646", to: `artwork/${locale}/header-a.png` },
    { from: "search.png", size: "3840x2560", to: `artwork/${locale}/search-a.png` },
  ]);
}

test("a language with a missing or wrong picture keeps the whole set from going out with a release", () => {
  expect(problems(finishedSet())).toStrictEqual([]);

  const unfinished = finishedSet()
    .filter((picture) => picture.to !== "artwork/ja/search-a.png")
    .map((picture) =>
      picture.to === "screenshots/tr/ipad-3.png" ? { ...picture, size: "1206x2622" } : picture,
    );

  expect(problems(unfinished)).toStrictEqual([
    "artwork/ja/search-* has 0 of 1 pictures.",
    "ipad-3.png is 1206x2622, not 2064x2752.",
  ]);
});
