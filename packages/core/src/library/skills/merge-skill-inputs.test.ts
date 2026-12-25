import { db, foundRow, sql } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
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

    const gate = holdLock({
      lock: (tx) =>
        tx.execute(sql`SELECT id FROM skills WHERE id = ${incoming.id}::uuid FOR UPDATE`),
    });

    const pid = await gate.pid;

    const first = mergeSkillForAdmin({
      approval: incomingApproval,
      duplicateId: incoming.id,
      survivorId: duplicate.id,
    });

    const writes: Promise<unknown>[] = [first];

    try {
      await waitForBlockedStatement(pid, /(?:FROM skills|UPDATE "public"\."skills")/u);

      writes.push(
        mergeSkillForAdmin({
          approval: duplicateApproval,
          duplicateId: duplicate.id,
          survivorId: survivor.id,
        }),
      );

      await waitForBlockedStatement(pid, /FROM plans AS plan[\s\S]*FOR UPDATE/u);
    } finally {
      gate.release();
      await Promise.all([gate.done, ...writes]);
    }

    await expect(first).resolves.toMatchObject({ status: "merged" });

    await Promise.all(
      [incomingPlan, duplicatePlan, survivorPlan, masteryPlan].map(({ plan }, index) =>
        expect(
          db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
        ).resolves.toMatchObject({ inputVersion: index === 2 ? 1 : 2 }),
      ),
    );

    await expect(
      db.query.learnerSkills.findFirst({ where: { userId: masteryPlan.user.id } }).then(foundRow),
    ).resolves.toMatchObject({ skillId: survivor.id });

    await expect(
      db.query.skills.findFirst({ where: { id: incoming.id } }).then(foundRow),
    ).resolves.toMatchObject({ mergedIntoId: survivor.id });
  });
});
