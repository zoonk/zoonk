import { describe, expect, it } from "vitest";
import { findProductPage } from "./find-product-pictures";

const home = "https://fernwood.com/";

const links = [
  { name: "Ember and the other kilns we make", url: "https://fernwood.com/kilns" },
  { name: "Ember", url: "https://fernwood.com/ember" },
  { name: "Fernwood", url: home },
  { name: "Glaze Book", url: "https://shop.example/glaze-book" },
];

const find = (name: string) => findProductPage({ home, links, name });

describe(findProductPage, () => {
  it("opens the page named after the product, never a list, the home page or someone else's site", () => {
    expect(find("Ember")).toBe("https://fernwood.com/ember");
    expect(find("Fernwood")).toBeNull();
    expect(find("Glaze Book")).toBeNull();
    expect(find("Wheel")).toBeNull();
  });
});
