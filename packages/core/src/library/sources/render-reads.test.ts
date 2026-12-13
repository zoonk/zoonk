import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { signedInCourseGoal } from "../../view-models/_test-utils/course-goal";
import { listGoalChangeNotices } from "./source-change-notices";

describe("Today source supporting reads", () => {
  it("reads change notices without writing", async () => {
    const { goal } = await signedInCourseGoal();

    const counts = await countDatabaseStatements(async () =>
      listGoalChangeNotices({ goalId: goal.id }),
    );

    expect(counts.writes).toBe(0);
    expect(counts.result.status).toBe("ready");
  });
});
