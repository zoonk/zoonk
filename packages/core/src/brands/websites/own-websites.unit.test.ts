import { describe, expect, it } from "vitest";
import { findWebsiteOf, isOwnWebsite } from "./own-websites";

const MAIN = { id: "main", isMain: true, name: "halden.example", url: "https://halden.example/" };

const SHOP = {
  id: "shop",
  isMain: false,
  name: "shop.halden.example",
  url: "https://shop.halden.example",
};

const FRENCH = {
  id: "french",
  isMain: false,
  name: "shop.halden.example/fr",
  url: "https://shop.halden.example/fr",
};

const OTHER = {
  id: "other",
  isMain: false,
  name: "wrenbikes.example",
  url: "https://wrenbikes.example",
};

function find(url: string) {
  const websites = [MAIN, SHOP, FRENCH, OTHER];
  return findWebsiteOf({ domain: "halden.example", url, websites })?.id ?? null;
}

function owns(url: string, provedDomain: string | null = null) {
  return isOwnWebsite({ domain: "halden.example", website: { provedDomain, url } });
}

function ownsOnPlatform(url: string) {
  return isOwnWebsite({ domain: "halden.github.io", website: { provedDomain: null, url } });
}

describe(isOwnWebsite, () => {
  it("takes any address of the page's own domain, and another only once it's proved", () => {
    expect(owns("https://shop.halden.example")).toBe(true);
    expect(owns("https://wrenbikes.example")).toBe(false);
    expect(owns("https://wrenbikes.example", "wrenbikes.example")).toBe(true);
    expect(owns("https://wrenbikes.example", "elsewhere.example")).toBe(false);
  });

  it("never takes another tenant of the platform a site is hosted on", () => {
    expect(ownsOnPlatform("https://halden.github.io/docs")).toBe(true);
    expect(ownsOnPlatform("https://someone-else.github.io")).toBe(false);
  });
});

describe(findWebsiteOf, () => {
  it("picks the closest website that holds the address", () => {
    expect(find("https://shop.halden.example/bikes/one")).toBe("shop");
    expect(find("https://shop.halden.example/fr/velo")).toBe("french");
    expect(find("https://shop.halden.example/friends")).toBe("shop");
    expect(find("https://wrenbikes.example/")).toBe("other");
  });

  it("leaves the domain's other addresses with the main website, and nobody else's", () => {
    expect(find("https://docs.halden.example/start")).toBe("main");
    expect(find("https://velocino.example/")).toBeNull();
  });
});
