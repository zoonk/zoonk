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

test("an empty marketing pages section doesn't count", () => {
  expect(
    marketingPagesProblem({
      body: "## Marketing pages\n\n<!-- todo -->\n\n## Judgment calls\n\n- One.",
      changedPaths: [LESSON_FILE],
      title: "feat(learn): show the next lesson first",
    }),
  ).not.toBeNull();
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
