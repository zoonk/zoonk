import { type TransactionClient, prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockAdminSession, mockSession } from "../_test-utils/mock-session";
import { approvalFor } from "../_test-utils/staff-approval";
import { moveGoalTimeZoneInTransaction } from "../learner/_utils/move-goal-time-zone";
import { buildExamIdentityKey } from "./exams/exam-identity";
import { readBlueprintContent, saveExamBlueprint } from "./exams/save-exam-blueprint";
import { setSkillsPrerequisites } from "./skills/create-skill";
import { mergeSkillForAdmin } from "./skills/merge-skill";

const WRITERS = [
  { inputVersion: 0, sourceVersion: 1, writer: "prerequisites" },
  { inputVersion: 0, sourceVersion: 1, writer: "blueprint" },
  { inputVersion: 1, sourceVersion: 1, writer: "merge" },
  { inputVersion: 1, sourceVersion: 0, writer: "zone" },
] as const;

type Writer = (typeof WRITERS)[number]["writer"];

async function dependentPlan({
  userId,
  ...attrs
}: { userId?: string } & Omit<Parameters<typeof planFixture>[0], "goalId">) {
  const user = userId ? { id: userId } : await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ ...attrs, goalId: goal.id });
  return { goal, plan, user };
}

async function fixture(writer: Writer) {
  if (writer === "zone") {
    const first = await dependentPlan({});
    const second = await dependentPlan({ userId: first.user.id });

    await prisma.goal.update({
      data: { timezone: "America/Sao_Paulo" },
      where: { id: first.goal.id },
    });

    mockSession(first.user.id);

    return {
      lock: (tx: TransactionClient) =>
        tx.$queryRaw`SELECT id FROM goals WHERE id = ${first.goal.id}::uuid FOR UPDATE`,
      plans: [first.plan, second.plan],
      read: () => prisma.goal.findUniqueOrThrow({ where: { id: first.goal.id } }),
      write: () =>
        prisma.$transaction((tx) =>
          moveGoalTimeZoneInTransaction(tx, {
            fromZone: "America/Sao_Paulo",
            goalId: first.goal.id,
            toZone: "America/Argentina/Buenos_Aires",
            userId: first.user.id,
          }),
        ),
    };
  }

  if (writer === "blueprint") {
    const source = await sourceFixture();

    const identity = {
      board: null,
      country: "BR",
      language: "en",
      name: crypto.randomUUID(),
      ownerId: null,
      role: null,
    };

    const blueprint = await examBlueprintFixture({ identityKey: buildExamIdentityKey(identity) });
    const plans = await Promise.all([dependentPlan({}), dependentPlan({})]);

    await prisma.goal.updateMany({
      data: { examBlueprintId: blueprint.id },
      where: { id: { in: plans.map(({ goal }) => goal.id) } },
    });

    const content = readBlueprintContent(blueprint);

    return {
      lock: (tx: TransactionClient) =>
        tx.$queryRaw`SELECT id FROM exam_blueprints WHERE id = ${blueprint.id}::uuid FOR UPDATE`,
      plans: plans.map(({ plan }) => plan),
      read: () => prisma.examBlueprint.findUniqueOrThrow({ where: { id: blueprint.id } }),
      write: () =>
        saveExamBlueprint({
          content: {
            ...content,
            edition: { ...content.edition, questionCount: 42, sourceHash: source.contentHash },
          },
          identity,
          provenance: {
            generatedAt: new Date(),
            model: "test/fixture",
            promptVersion: "test",
            runId: crypto.randomUUID(),
          },
          sourceId: source.id,
        }),
    };
  }

  const [duplicate, survivor, alias] = await Promise.all([
    skillFixture(),
    skillFixture(),
    skillFixture(),
  ]);

  if (writer === "prerequisites") {
    const plans = await Promise.all([
      dependentPlan({ sourceSkillIds: [duplicate.id] }),
      dependentPlan({ sourceSkillIds: [duplicate.id] }),
    ]);

    return {
      lock: (tx: TransactionClient) =>
        tx.$queryRaw`SELECT id FROM skills WHERE id = ${duplicate.id}::uuid FOR UPDATE`,
      plans: plans.map(({ plan }) => plan),
      read: () => prisma.skillPrerequisite.findMany({ where: { skillId: duplicate.id } }),
      write: () =>
        setSkillsPrerequisites({
          among: new Set([survivor.id]),
          prerequisitesBySkill: new Map([[duplicate.id, [survivor.id]]]),
        }),
    };
  }

  await prisma.skill.update({ data: { mergedIntoId: duplicate.id }, where: { id: alias.id } });

  const [duplicatePlan, survivorPlan, aliasPlan, masteryPlan] = await Promise.all([
    dependentPlan({ sourceSkillIds: [duplicate.id] }),
    dependentPlan({ sourceSkillIds: [survivor.id] }),
    dependentPlan({ sourceSkillIds: [alias.id] }),
    dependentPlan({ sourceSkillIds: [crypto.randomUUID()] }),
  ]);

  await learnerSkillFixture({ skillId: duplicate.id, userId: masteryPlan.user.id });
  const admin = await userFixture({ role: "admin" });

  mockAdminSession(admin.id);

  const key = await passkeyFixture(admin.id);
  const skills = { duplicateId: duplicate.id, survivorId: survivor.id };

  const approval = await approvalFor(key, (signed) =>
    mergeSkillForAdmin({ ...skills, approval: signed }),
  );

  return {
    lock: (tx: TransactionClient) =>
      tx.$queryRaw`SELECT id FROM learner_skills WHERE skill_id = ${duplicate.id}::uuid FOR UPDATE`,
    plans: [duplicatePlan.plan, survivorPlan.plan, aliasPlan.plan, masteryPlan.plan],
    read: () => prisma.skill.findUniqueOrThrow({ where: { id: duplicate.id } }),
    write: () => mergeSkillForAdmin({ ...skills, approval }),
  };
}

async function inputVersions(planIds: string[]) {
  return prisma.plan.findMany({
    orderBy: { id: "asc" },
    select: { inputVersion: true, sourceVersion: true },
    where: { id: { in: planIds } },
  });
}

describe("plan input writers", () => {
  it.each(WRITERS)(
    "$writer marks the complete affected union without touching unrelated plans",
    async ({ writer, inputVersion, sourceVersion }) => {
      const context = await fixture(writer);
      const unrelated = await dependentPlan({});
      await context.write();

      await expect(inputVersions(context.plans.map(({ id }) => id))).resolves.toStrictEqual(
        context.plans.map(() => ({ inputVersion, sourceVersion })),
      );

      await expect(inputVersions([unrelated.plan.id])).resolves.toStrictEqual([
        { inputVersion: 0, sourceVersion: 0 },
      ]);
    },
  );

  it.each(WRITERS)(
    "$writer waits for the plan before changing its domain inputs",
    async ({ writer, inputVersion, sourceVersion }) => {
      const context = await fixture(writer);
      const before = await context.read();
      const held = Promise.withResolvers<number>();
      const resume = Promise.withResolvers<null>();

      const holder = prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM plans WHERE id = ${context.plans[0]!.id}::uuid FOR UPDATE`;
        await context.lock(tx);
        const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
        held.resolve(backend!.pid);
        await resume.promise;
      });

      const pid = await held.promise;
      const writing = context.write();

      try {
        await waitForBlockedStatement(pid, /FROM plans[\s\S]*FOR UPDATE/u);

        await expect(context.read()).resolves.toStrictEqual(before);
      } finally {
        resume.resolve(null);
        await Promise.all([holder, writing]);
      }

      await expect(inputVersions(context.plans.map(({ id }) => id))).resolves.toStrictEqual(
        context.plans.map(() => ({ inputVersion, sourceVersion })),
      );
    },
  );
});
