import { describe, expect, it } from "vitest";
import { getCourseVariantRules } from "./course-variant-robots";

function toPattern(rule: string): RegExp {
  const anchored = rule.endsWith("$");

  const body = (anchored ? rule.slice(0, -1) : rule)
    .split("*")
    .map((part) => part.replaceAll(/[.+?^${}()|[\]\\]/gu, String.raw`\$&`))
    .join(".*");

  return new RegExp(`^${body}${anchored ? "$" : ""}`, "u");
}

/** RFC 9309: the longest matching rule decides, `Allow` wins a tie, and no match allows. */
function isAllowed(rules: { allow: string[]; disallow: string[] }, path: string): boolean {
  const longest = (list: string[]) =>
    Math.max(-1, ...list.filter((rule) => toPattern(rule).test(path)).map((rule) => rule.length));

  return longest(rules.allow) >= longest(rules.disallow);
}

describe(getCourseVariantRules, () => {
  const rules = getCourseVariantRules([
    { brandSlug: "ai", courseSlug: "spanish", language: "en" },
    { brandSlug: "ai", courseSlug: "spanish-es", language: "es" },
    { brandSlug: "ai", courseSlug: "historia-pt", language: "pt-BR" },
    { brandSlug: "ai", courseSlug: "insansız-hava-tr", language: "tr" },
  ]);

  it.each([
    "/b/ai/c/spanish",
    "/b/ai/c/spanish/ch/verbs/l/ser",
    "/b/ai/c/spanish/share-card",
    "/es/b/ai/c/spanish-es/ch/verbos",
    "/pt/b/ai/c/historia-pt",
    "/pt/b/ai/c/historia-pt/ch/colonia/l/engenhos",
    `/tr/b/ai/c/${encodeURIComponent("insansız-hava-tr")}/ch/giris`,
    "/ko/b/ai/courses/spanish",
    "/ko/b/ai",
    "/ko/courses",
  ])("keeps %s open to crawlers", (path) => {
    expect(isAllowed(rules, path)).toBe(true);
  });

  it.each([
    "/ko/b/ai/c/spanish",
    "/es/b/ai/c/spanish/ch/verbs/l/ser",
    "/en/b/ai/c/spanish",
    "/b/ai/c/spanish-es",
    "/de/b/ai/c/spanish-es/ch/verbos",
    "/b/ai/c/historia-pt/ch/colonia",
    "/es/b/ai/c/historia-pt",
    `/de/b/ai/c/${encodeURIComponent("insansız-hava-tr")}`,
  ])("keeps crawlers off %s, another language's copy", (path) => {
    expect(isAllowed(rules, path)).toBe(false);
  });

  it("keeps crawlers off a new course's copies before any rule names it", () => {
    expect(isAllowed(rules, "/fr/b/ai/c/astronomia-pt/ch/estrelas/l/o-sol")).toBe(false);
  });
});
