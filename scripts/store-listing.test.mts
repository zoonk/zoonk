import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

/** Each field's limit in the store's console: App Store Connect counts the keyword field in bytes. */
const LIMITS = {
  android: {
    full_description: { characters: 4000 },
    short_description: { characters: 80 },
    title: { characters: 30 },
  },
  apple: {
    description: { characters: 4000 },
    keywords: { bytes: 100 },
    name: { characters: 30 },
    promotional_text: { characters: 170 },
    subtitle: { characters: 30 },
  },
} as const;

const ROOT = join(import.meta.dirname, "..");

describe.each(Object.entries(LIMITS))("%s store listing", (app, fields) => {
  const folder = join(ROOT, "apps", app, "store-listing");
  const locales = readdirSync(folder);

  test.each(locales)("%s fills every field within its limit", (locale) => {
    const problems = Object.entries(fields).flatMap(([field, limit]) => {
      const text = readFileSync(join(folder, locale, `${field}.txt`), "utf8");
      const size =
        "bytes" in limit ? Buffer.byteLength(text) : [...new Intl.Segmenter().segment(text)].length;
      const max = "bytes" in limit ? limit.bytes : limit.characters;
      return text.trim() === "" || size > max ? [`${field}: ${size} of ${max}`] : [];
    });

    expect(problems).toStrictEqual([]);
  });
});
