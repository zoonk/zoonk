import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { describe, expect, it } from "vitest";
import { PLAN_SHOWN, examTestGoalFixture } from "../_test-utils/exam-test-goal";
import { updateFocusTest } from "./update-focus-test";

const SUBJECTS = [
  { name: "Português", questions: 8 },
  { name: "Direito Administrativo", questions: 12 },
  { name: "Informática", questions: 4 },
];

describe(updateFocusTest, () => {
  it("stops Today's suggestion of the test once, and answers the test as it stands", async () => {
    const { goal } = await examTestGoalFixture({ goal: PLAN_SHOWN, subjects: SUBJECTS });
    const dismiss = () => updateFocusTest({ goalId: goal.id, input: { suggestion: "dismissed" } });

    await expect(dismiss()).resolves.toStrictEqual({
      focusTest: { offer: null, sitting: null, state: "checked", suggestsFocus: true },
      status: "ready",
    });

    const first = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    await dismiss();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ details: first.details });
  });

  it("has no controls for a goal that isn't an exam, or for another learner's", async () => {
    const { user } = await examTestGoalFixture({ subjects: SUBJECTS });
    const other = await goalFixture({ userId: user.id });

    await expect(
      updateFocusTest({ goalId: other.id, input: { suggestion: "dismissed" } }),
    ).resolves.toStrictEqual({ status: "unavailable" });

    await expect(
      updateFocusTest({ goalId: crypto.randomUUID(), input: { suggestion: "dismissed" } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
