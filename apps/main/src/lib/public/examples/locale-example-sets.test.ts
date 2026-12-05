import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { describe, expect, it } from "vitest";
import { getLocaleExampleSet } from "./locale-example-sets";

const HEAP_TOPICS = 12;

describe(getLocaleExampleSet, () => {
  it.each(SUPPORTED_LOCALES)(
    "draws %s's exam heap from a dozen or more different topics",
    (locale) => {
      const { topics } = getLocaleExampleSet(locale).exam;

      expect(new Set(topics).size).toBe(topics.length);
      expect(topics.length).toBeGreaterThanOrEqual(HEAP_TOPICS);
    },
  );

  it.each(SUPPORTED_LOCALES)(
    "never asks %s readers to learn the language they're reading",
    (locale) => {
      expect(getLocaleExampleSet(locale).move).toBe(locale === "en" ? "mexico-city" : "london");
    },
  );

  it.each(SUPPORTED_LOCALES)("lists %s's exam sittings in date order", (locale) => {
    const { exam } = getLocaleExampleSet(locale);
    const sittings = "sittings" in exam ? [...exam.sittings] : [];

    expect(sittings).toStrictEqual(sittings.toSorted());
  });

  it.each(SUPPORTED_LOCALES)("gives %s's career plan its own topic names", (locale) => {
    const { career } = getLocaleExampleSet(locale);
    const names = [career.skipped, ...career.topics.map((topic) => topic.title)];

    expect(new Set(names).size).toBe(names.length);
  });
});
