import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, test } from "vitest";
import { type MarketingSlug } from "../apps/main/src/lib/public/marketing-pages.ts";
import { STORE_FRAMES } from "./marketing/store/frames.mts";

const PAGES = [
  "exam-prep",
  "language-learning",
  "conversation-practice",
  "mock-exams",
] as const satisfies readonly MarketingSlug[];

const APPLE = join(import.meta.dirname, "../apps/apple/store-listing");
const PLAY = join(import.meta.dirname, "../apps/android/store-listing");

function locales(folder: string) {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(folder, entry.name));
}

function field(path: string) {
  const text = readFileSync(`${path}.txt`, "utf8");

  expect(text.trim()).not.toBe("");

  return text;
}

function characters(text: string) {
  return [...new Intl.Segmenter().segment(text)].length;
}

function overLimit(folder: string, limits: Record<string, number>) {
  return Object.entries(limits).flatMap(([key, max]) => {
    const path = join(folder, key);
    const text = field(path);
    const size = key === "keywords" ? Buffer.byteLength(text) : characters(text);

    return size > max ? [`${path}: ${size} of ${max}`] : [];
  });
}

function lines(path: string) {
  const items = field(path).trimEnd().split("\n");

  expect(items).not.toContain("");
  expect(new Set(items).size).toBe(items.length);

  return items;
}

const APPLE_PAGE = { keywords: 100, promotional_text: 170 };
const PLAY_PAGE = { full_description: 4000, short_description: 80 };

describe.each(locales(APPLE))("%s", (folder) => {
  it("fits the App Store fields", () => {
    expect(
      overLimit(folder, { ...APPLE_PAGE, description: 4000, name: 30, subtitle: 30 }),
    ).toStrictEqual([]);
  });

  it.each(PAGES)("%s fits and uses only this version’s keywords", (slug) => {
    const page = join(folder, slug);

    expect(overLimit(page, APPLE_PAGE)).toStrictEqual([]);

    const pool = field(join(folder, "keywords")).split(",");
    const keywords = field(join(page, "keywords")).split(",");

    expect(pool).toStrictEqual(expect.arrayContaining(keywords));
  });

  it("has every App Store picture, in the page’s order", () => {
    const pictures = join(folder, "pictures");

    const frames = STORE_FRAMES.default.map(
      (frame, index) => `${String(index + 1).padStart(2, "0")}-${frame}.png`,
    );

    expect(readdirSync(pictures).toSorted()).toStrictEqual(
      ["duo", "header.png", "ipad", "iphone", "search.png"].toSorted(),
    );

    for (const device of ["duo", "ipad", "iphone"]) {
      expect(readdirSync(join(pictures, device)).toSorted()).toStrictEqual(frames);
    }
  });

  it("discloses Plus in the mock exam promotion", () => {
    expect(field(join(folder, "mock-exams/promotional_text"))).toContain("Zoonk Plus");
  });
});

describe.each(locales(PLAY))("%s", (folder) => {
  it("fits the Play listing and subscription benefit slots", () => {
    expect(overLimit(folder, { ...PLAY_PAGE, title: 30 })).toStrictEqual([]);

    const benefits = lines(join(folder, "plus_benefits"));

    expect(benefits.length).toBeLessThanOrEqual(4);

    for (const benefit of benefits) {
      expect(characters(benefit)).toBeLessThanOrEqual(40);
    }
  });

  it.each(PAGES)("%s fits and keeps the local subscription terms", (slug) => {
    const page = join(folder, slug);

    expect(overLimit(page, PLAY_PAGE)).toStrictEqual([]);

    lines(join(page, "search_terms"));
    const description = field(join(folder, "full_description"));
    const footer = description.slice(description.indexOf("ZOONK PLUS\n"));

    expect(footer).toContain("Google Play");
    expect(field(join(page, "full_description")).endsWith(footer)).toBe(true);
  });

  it("discloses Plus up front in both mock exam descriptions", () => {
    const page = join(folder, "mock-exams");

    expect(field(join(page, "short_description"))).toContain("Zoonk Plus");
    expect(field(join(page, "full_description")).split("\n")[0]).toContain("Zoonk Plus");
  });
});

test("fits Play’s tag picker", () => {
  expect(lines(join(PLAY, "tags")).length).toBeLessThanOrEqual(5);
});

test("fits Apple’s launch nomination", () => {
  const folder = join(APPLE, "en-US/featuring");

  expect(overLimit(folder, { description: 1000, helpful_details: 500, name: 60 })).toStrictEqual(
    [],
  );

  const urls = lines(join(folder, "supplemental_materials"));

  expect(urls.length).toBeLessThanOrEqual(5);

  for (const url of urls) {
    expect(new URL(url).origin).toBe("https://www.zoonk.com");
  }
});
