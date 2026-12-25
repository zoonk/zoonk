import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { writeSeed, writeSeedPersonaCopy } from "@zoonk/db/prisma/seed";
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

  const { email, userId } = await writeSeedPersonaCopy(prisma, {
    copyKey,
    email: `persona-pedro-${copyKey}@zoonk.test`,
    persona: "stocks",
  });

  const lesson = await libraryLessonFixture({
    identityKey: scopeIdentityKey({ key: `own-lesson-${randomUUID()}`, ownerId: userId }),
    ownerId: userId,
    visibility: "private",
  });

  const item = await prisma.planItem.findFirstOrThrow({
    orderBy: { position: "asc" },
    where: { kind: "lesson", plan: { goal: { userId } } },
  });

  await prisma.planItem.update({ data: { lessonId: lesson.id }, where: { id: item.id } });

  return { email, lesson, userId };
}

async function loadPlan(userId: string) {
  const goal = await prisma.goal.findFirstOrThrow({
    include: { plan: { include: { changes: true, items: { orderBy: { position: "asc" } } } } },
    where: { userId },
  });

  const sessions = await prisma.studySession.findMany({
    include: { blocks: { orderBy: { position: "asc" } } },
    orderBy: { localDate: "asc" },
    where: { userId },
  });

  return { goal, sessions };
}

describe("persona command", () => {
  beforeAll(async () => {
    await writeSeed(prisma);
  }, 120_000);

  describe(createPersona, () => {
    it("leaves its mocks' own questions and prompts until removing its copy frees them", async () => {
      const { email, userId } = await createPersona({ name: "ana", state: "mock-in-progress" });

      const [uses, admissions] = await Promise.all([
        prisma.mockItemUse.count({ where: { userId } }),
        prisma.writingAdmission.findMany({ select: { itemIds: true }, where: { userId } }),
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
        prisma.lesson.findUnique({ where: { id: source.lesson.id } }),
        prisma.goal.count({ where: { userId: clone.userId } }),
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
