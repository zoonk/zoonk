import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { writeSeed, writeSeedPersonaCopy } from "@zoonk/db/seed";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { clonePersona, createPersona } from "./personas";
import { countTestLeftovers, findTestLearners, removeTestLearner } from "./test-learners";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

async function createSource() {
  const copyKey = randomUUID().slice(0, 6);

  const { email, userId } = await writeSeedPersonaCopy(db, {
    copyKey,
    email: `persona-pedro-${copyKey}@zoonk.test`,
    persona: "stocks",
  });

  const lesson = await libraryLessonFixture({
    identityKey: scopeIdentityKey({ key: `own-lesson-${randomUUID()}`, ownerId: userId }),
    ownerId: userId,
    visibility: "private",
  });

  const item = foundRow(
    await db.query.planItems.findFirst({
      orderBy: { position: "asc" },
      where: { kind: "lesson", plan: { goal: { userId } } },
    }),
  );

  await db
    .update(tables.planItems)
    .set({ lessonId: lesson.id })
    .where(eq(tables.planItems.id, item.id));

  return { email, lesson, userId };
}

async function loadPlan(userId: string) {
  const goal = foundRow(
    await db.query.goals.findFirst({
      where: { userId },
      with: { plan: { with: { changes: true, items: { orderBy: { position: "asc" } } } } },
    }),
  );

  const sessions = await db.query.studySessions.findMany({
    orderBy: { localDate: "asc" },
    where: { userId },
    with: { blocks: { orderBy: { position: "asc" } } },
  });

  return { goal, sessions };
}

describe("persona command", () => {
  beforeAll(async () => {
    await writeSeed(db);
  }, 120_000);

  describe(createPersona, () => {
    it("leaves its mocks' own questions and prompts until removing its copy frees them", async () => {
      const { email, userId } = await createPersona({ name: "ana", state: "mock-in-progress" });

      const [uses, admissions] = await Promise.all([
        db.$count(tables.mockItemUses, eq(tables.mockItemUses.userId, userId)),
        db.query.writingAdmissions.findMany({ columns: { itemIds: true }, where: { userId } }),
      ]);

      const held = uses + admissions.flatMap(({ itemIds }) => itemIds).length;
      const before = await countTestLeftovers();

      await removeTestLearner({ email, emailVerified: true, id: userId, name: "Ana" });
      const after = await countTestLeftovers();

      expect(admissions).not.toHaveLength(0);
      expect(after.mockQuestions - before.mockQuestions).toBe(held);
    });
  });

  describe(clonePersona, () => {
    it("removes a copy without touching its source, and keeps onboarded sources", async () => {
      const source = await createSource();
      const clone = await clonePersona({ from: source.email });
      const before = await loadPlan(source.userId);

      await removeTestLearner({
        email: clone.email,
        emailVerified: true,
        id: clone.userId,
        name: "Clone",
      });

      const [after, sourceLesson, cloneRows] = await Promise.all([
        loadPlan(source.userId),
        db.query.lessons.findFirst({ where: { id: source.lesson.id } }),
        db.$count(tables.goals, eq(tables.goals.userId, clone.userId)),
      ]);

      expect(after).toStrictEqual(before);
      expect(sourceLesson?.ownerId).toBe(source.userId);
      expect(cloneRows).toBe(0);

      const onboarded = await userFixture({ email: `onboarded-sofia-${randomUUID()}@zoonk.test` });
      const goal = await goalFixture({ timezone: "America/Sao_Paulo", userId: onboarded.id });
      await planFixture({ goalId: goal.id });

      const [learners, copy] = await Promise.all([
        findTestLearners(),
        clonePersona({ from: onboarded.email }),
      ]);

      expect(learners.map((learner) => learner.email)).not.toContain(onboarded.email);
      expect(copy.email).toMatch(/^persona-sofia-[\da-f-]+-[\da-f]{6}@zoonk\.test$/u);
    });
  });
});
