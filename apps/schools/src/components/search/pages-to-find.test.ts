import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const APP = join(import.meta.dirname, "../../app/[lang]/(app)");

/** Opened from another page, about something of its own, or never offered: nobody looks for them by name. */
const NOT_LOOKED_FOR = new Set([
  "/asks",
  "/catch-up",
  "/children/away",
  "/children/write",
  "/library/courses",
  "/library/from-file",
  "/people/add/student",
  "/people/families",
  "/people/staff",
  "/people/students",
  "/plans/to-read",
  "/results/skill",
  "/results/square",
  "/results/town",
  "/results/training",
  "/results/use",
  "/schools/agreement",
  "/settings/grading/bring",
  "/settings/grading/curriculum",
  "/settings/town",
  "/settings/year/next",
  "/today/families",
  "/today/late",
  "/today/not-taken",
  "/today/waiting",
]);

const SOURCES = [
  ...readdirSync(import.meta.dirname).filter((name) => name.startsWith("use-")),
  "search-dialog.tsx",
  "../app/school-navigation.tsx",
]
  .map((name) => readFileSync(join(import.meta.dirname, name), "utf8"))
  .join("\n");

describe("the pages the box knows", () => {
  it("finds every page that has an address of its own", () => {
    const pages = readdirSync(APP, { recursive: true })
      .map(String)
      .filter((path) => path.endsWith("page.tsx") && !path.includes("["))
      .map((path) => `/${path.replace(/\/page\.tsx$/u, "")}`);

    const missing = pages.filter(
      (page) =>
        !NOT_LOOKED_FOR.has(page) &&
        !SOURCES.includes(`"${page}"`) &&
        !SOURCES.includes(`\`${page}?`),
    );

    expect(pages.length).toBeGreaterThan(20);

    expect(
      missing,
      "Give each its words in use-page-words.ts, and a row in use-page-tasks.ts",
    ).toStrictEqual([]);
  });
});
