import { db, foundRow } from "@zoonk/db";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

const MOCK_ENDED = new Date("2026-11-10T12:00:00Z").getTime();
const NEXT_MORNING = new Date("2026-11-11T06:00:00Z").getTime();

describe("path stability", () => {
  it("keeps the saved path on repeat reads and on refreshes all day, when a mock left topics equally known", async () => {
    freezeClock();
    vi.setSystemTime(NEXT_MORNING);

    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({
        chapterPerSkill: true,
        skills: [{ lessons: 2 }, { lessons: 2 }, { lessons: 2 }, { builds: 0, lessons: 2 }],
      }),
    ]);

    await Promise.all(
      library.skills.map((skill, index) =>
        learnerSkillFixture({
          difficulty: 2.1181,
          lastReviewedAt: new Date(MOCK_ENDED - index * 10),
          reps: 1,
          skillId: skill.id,
          stability: 2.3065,
          state: "learning",
          userId: user.id,
        }),
      ),
    );

    const { goal } = await unplannedGoalFixture({ kind: "exam", timezone: "UTC", userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });
    mockSession(user.id);

    const read = () =>
      db.query.plans
        .findFirst({
          where: { goalId: goal.id },
          with: { items: { orderBy: { position: "asc" } } },
        })
        .then(foundRow);

    const before = await read();

    expect([...new Set(before.items.flatMap((item) => item.skillId ?? []))]).toStrictEqual(
      library.skills.map((skill) => skill.id),
    );

    const { result, writes } = await countDatabaseStatements(async () => {
      const first = await getGoalPath(goal.id);
      const second = await getGoalPath(goal.id);
      return { first, second };
    });

    expect(result.first).toStrictEqual(result.second);
    expect(result.first.status).toBe("ready");
    expect(writes).toBe(0);

    for (const hours of [0, 1, 2, 3, 5, 8, 13, 17]) {
      vi.setSystemTime(NEXT_MORNING + hours * MS_PER_HOUR);

      // oxlint-disable-next-line no-await-in-loop -- each refresh follows the last one's plan
      await expect(refreshGoalPath({ goalId: goal.id })).resolves.toStrictEqual({
        status: "unchanged",
      });
    }

    await expect(read()).resolves.toStrictEqual(before);
  });
});
