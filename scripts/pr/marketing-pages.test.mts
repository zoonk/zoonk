import { expect, test } from "vitest";
import { marketingPagesProblem } from "./marketing-pages.mts";

const LESSON_FILE = "packages/core/src/lessons/plan.ts";
const PAGE_FILE = "apps/main/src/components/marketing/pages/study-plan.tsx";

test("a learner feature that changes no marketing page and says nothing about them is held", () => {
  expect(
    marketingPagesProblem({
      body: "Adds pronunciation practice.",
      changedPaths: [LESSON_FILE],
      title: "feat(core): practice pronunciation",
    }),
  ).toContain("## Marketing pages");
});

test("reverting a learner feature is held like adding one", () => {
  expect(
    [
      'Revert "feat(main): show the mind map maker"',
      'Revert "Revert "feat(learn): show the next lesson first""',
    ].map((title) => marketingPagesProblem({ body: "", changedPaths: [LESSON_FILE], title })),
  ).not.toContain(null);
});

test("a learner feature that updates a marketing page passes", () => {
  expect(
    marketingPagesProblem({
      body: "",
      changedPaths: [LESSON_FILE, PAGE_FILE],
      title: "feat(core): practice pronunciation",
    }),
  ).toBeNull();
});

test("a learner feature that says which pages it checked passes", () => {
  expect(
    marketingPagesProblem({
      body: "## Summary\n\nAdds it.\n\n## Marketing pages\n\nNone: the study plan page doesn't describe this screen.\n\n## Judgment calls\n\n- One.",
      changedPaths: [LESSON_FILE],
      title: "feat(learn): show the next lesson first",
    }),
  ).toBeNull();
});

test("a marketing pages section with only comments or subheadings doesn't count", () => {
  expect(
    [
      "## Marketing pages\n\n<!-- todo -->\n\n## Judgment calls\n\n- One.",
      "## Marketing pages\n\n- <!-- which pages? -->\n\n## Judgment calls\n\n- One.",
      "## Marketing pages\n\n### Judgment calls\n",
    ].map((body) =>
      marketingPagesProblem({
        body,
        changedPaths: [LESSON_FILE],
        title: "feat(learn): show the next lesson first",
      }),
    ),
  ).not.toContain(null);
});

test("a learner feature that changes any marketing page's entry point or content passes", () => {
  const pages = [
    "apps/main/src/components/pricing/plus-benefits.tsx",
    "apps/main/src/app/[lang]/(instant)/(home)/page.tsx",
    "apps/main/src/app/[lang]/(instant)/features/[slug]/page.tsx",
    "apps/main/src/app/[lang]/(instant)/solutions/[slug]/page.tsx",
    "apps/main/src/app/[lang]/(instant)/courses/page.tsx",
    "apps/main/src/components/catalog-site/course-intro.tsx",
    "apps/main/src/components/tools/tool-heroes.tsx",
    "apps/main/src/lib/public/examples/mind-maps/outlines.json",
    "apps/main/public/marketing/stills/today/en-light-w470-3f9a1c2e.webp",
  ];

  expect(
    pages.map((path) =>
      marketingPagesProblem({ body: "", changedPaths: [path], title: "feat(main): add a tool" }),
    ),
  ).toStrictEqual(pages.map(() => null));
});

test("a learner feature that changes only the shared navigation or a page's test is held", () => {
  expect(
    [
      "apps/main/src/components/marketing/marketing-sheet.tsx",
      "apps/main/src/components/marketing/marketing-menus.tsx",
      "apps/main/src/components/pricing/billing-prices.test.ts",
    ].map((path) =>
      marketingPagesProblem({ body: "", changedPaths: [path], title: "feat(main): add a tool" }),
    ),
  ).not.toContain(null);
});

test("fixes and work learners never meet aren't held", () => {
  expect(
    [
      "fix(core): keep the plan in order",
      "feat(admin): list failed runs",
      "feat(agents): add a skill",
      "feat(blog): add the 3.0 post",
    ].map((title) => marketingPagesProblem({ body: "", changedPaths: [LESSON_FILE], title })),
  ).toStrictEqual([null, null, null, null]);
});
