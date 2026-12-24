import { prisma, queryRows, sql } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { approvalFor, signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { mergeSkillForAdmin } from "./merge-skill";

async function planFor(skillId: string) {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id, sourceSkillIds: [skillId] });
  return { plan, user };
}

describe("a merge's inputs while it waits", () => {
  it("moves on to every plan and learner another merge brought meanwhile", async () => {
    const [incoming, duplicate, survivor] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const [incomingPlan, duplicatePlan, survivorPlan, masteryPlan] = await Promise.all([
      planFor(incoming.id),
      planFor(duplicate.id),
      planFor(survivor.id),
      planFor(crypto.randomUUID()),
    ]);

    await learnerSkillFixture({ skillId: incoming.id, userId: masteryPlan.user.id });

    const { key: staffKey } = await signInStaffWithPasskey();

    const [incomingApproval, duplicateApproval] = await Promise.all(
      [
        { duplicateId: incoming.id, survivorId: duplicate.id },
        { duplicateId: duplicate.id, survivorId: survivor.id },
      ].map((skills) =>
        approvalFor(staffKey, (approval) => mergeSkillForAdmin({ ...skills, approval })),
      ),
    );

    const held = Promise.withResolvers<number>();
    const resume = Promise.withResolvers<null>();

    const gate = prisma.transaction(async (tx) => {
      await queryRows(
        sql`SELECT id FROM skills WHERE id = ${incoming.id}::uuid FOR UPDATE`,
        {},
        tx,
      );

      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      held.resolve(backend!.pid);
      await resume.promise;
    });

    const pid = await held.promise;

    const first = mergeSkillForAdmin({
      approval: incomingApproval,
      duplicateId: incoming.id,
      survivorId: duplicate.id,
    });

    const writes: Promise<unknown>[] = [first];
    let stage = "incoming merge source lock";

    try {
      await waitForBlockedStatement(pid, /(?:FROM skills|UPDATE "public"\."skills")/u);

      writes.push(
        mergeSkillForAdmin({
          approval: duplicateApproval,
          duplicateId: duplicate.id,
          survivorId: survivor.id,
        }),
      );

      stage = "second writer plan lock";
      await waitForBlockedStatement(pid, /FROM plans AS plan[\s\S]*FOR UPDATE/u);
    } catch (error) {
      const activity = await queryRows(
        sql`
          SELECT to_jsonb(activity) AS activity FROM (
            SELECT pid, query, wait_event_type, wait_event, pg_blocking_pids(pid) AS blockers
            FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()
          ) activity`,
        { activity: "pg/jsonb@1" },
      );

      throw new Error(`${stage}: ${JSON.stringify(activity)}`, { cause: error });
    } finally {
      resume.resolve(null);
      await Promise.all([gate, ...writes]);
    }

    await expect(first).resolves.toMatchObject({ status: "merged" });

    await Promise.all(
      [incomingPlan, duplicatePlan, survivorPlan, masteryPlan].map(({ plan }, index) =>
        expect(prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow()).resolves.toMatchObject(
          { inputVersion: index === 2 ? 1 : 2 },
        ),
      ),
    );

    await expect(
      prisma.orm.public.LearnerSkill.where({ userId: masteryPlan.user.id }).firstOrThrow(),
    ).resolves.toMatchObject({ skillId: survivor.id });

    await expect(
      prisma.orm.public.Skill.where({ id: incoming.id }).firstOrThrow(),
    ).resolves.toMatchObject({ mergedIntoId: survivor.id });
  });
});
