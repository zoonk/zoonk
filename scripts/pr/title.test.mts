import { expect, test } from "vitest";
import { titleProblem } from "./title.mts";

test.each([
  "feat(core): write plans for learners who work in their goal's field",
  "fix(android): keep the bottom bar above the keyboard",
  "chore(deps): update next to 16.5.1",
  "test(repo): delete low-value tests so CI runs faster",
  "chore(oxlint-plugin): flag a hand-made eyebrow",
  'Revert "fix(api): allow staging cors from previews (#1559)"',
])("accepts %s", (title) => {
  expect(titleProblem(title)).toBeNull();
});

test("a title with no scope is refused with the scoped title to write", () => {
  expect(titleProblem("feat: write plans for learners")).toMatch(
    /^The title "feat: write plans for learners" has no scope\. Write it as `feat\(<scope>\): write plans for learners`\. The scope is the app or package/u,
  );
});

test.each([
  ["an empty scope", "fix(): repair the plan", "has no scope"],
  ["a capitalized scope", "fix(Core): repair the plan", "has no scope"],
  [
    "a type the convention doesn't use",
    "docs(agents): explain the plan",
    "doesn't start with a commit type",
  ],
  ["no type at all", "Put the best day label under the day", "doesn't start with a commit type"],
  ["a breaking-change mark", "feat(core)!: drop the old plan", "isn't `type(scope): message`"],
  ["no space after the colon", "feat(core):drop the old plan", "isn't `type(scope): message`"],
  ["no message", "feat(core): ", "isn't `type(scope): message`"],
  ["a revert with nothing quoted", 'Revert ""', "doesn't start with a commit type"],
])("refuses %s", (_case, title, problem) => {
  expect(titleProblem(title)).toContain(problem);
});
