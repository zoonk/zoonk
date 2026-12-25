import { db, foundRow, matching, sql, tables } from "@zoonk/db";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { approvalFor, signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { addSkillsPrerequisites } from "./create-skill";
import { mergeSkillForAdmin } from "./merge-skill";

const GATE_NAMESPACE = 1_553_971;

// Leave these row-scoped triggers to run-database cleanup: dropping them here can block unrelated tests on an exclusive table lock.
describe("concurrent merges joined by a prerequisite", () => {
  it.each(Array.from({ length: 10 }, (_, index) => index))(
    "completes both connected merges without a deadlock (%i)",
    async () => {
      const [first, firstSurvivor, second, secondSurvivor] = await Promise.all([
        skillFixture(),
        skillFixture(),
        skillFixture(),
        skillFixture(),
      ]);

      await skillPrerequisiteFixture({ prerequisiteId: second.id, skillId: first.id });

      const { key: staffKey } = await signInStaffWithPasskey();

      const [firstApproval, secondApproval] = await Promise.all(
        [
          { duplicateId: first.id, survivorId: firstSurvivor.id },
          { duplicateId: second.id, survivorId: secondSurvivor.id },
        ].map((skills) =>
          approvalFor(staffKey, (approval) => mergeSkillForAdmin({ ...skills, approval })),
        ),
      );

      const key = crypto.randomUUID();
      const trigger = `merge_gate_${key.replaceAll("-", "")}`;

      await db.execute(
        sql.raw(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_advisory_xact_lock(${GATE_NAMESPACE}, hashtext('${key}')); RETURN NEW; END; $$`),
      );

      await db.execute(
        sql.raw(`CREATE TRIGGER ${trigger} BEFORE INSERT ON skill_prerequisites
      FOR EACH ROW WHEN ((NEW.skill_id = '${firstSurvivor.id}' AND NEW.prerequisite_id = '${second.id}')
        OR (NEW.skill_id = '${first.id}' AND NEW.prerequisite_id = '${secondSurvivor.id}'))
      EXECUTE FUNCTION ${trigger}()`),
      );

      const held = Promise.withResolvers<number>();
      const resume = Promise.withResolvers<null>();

      const gate = db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(${GATE_NAMESPACE}::int, hashtext(${key}))::text`,
        );

        const {
          rows: [backend],
        } = await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

        held.resolve(backend!.pid);
        await resume.promise;
      });

      const pid = await held.promise;

      const outcomes = Promise.allSettled([
        mergeSkillForAdmin({
          approval: firstApproval,
          duplicateId: first.id,
          survivorId: firstSurvivor.id,
        }),
        mergeSkillForAdmin({
          approval: secondApproval,
          duplicateId: second.id,
          survivorId: secondSurvivor.id,
        }),
      ]);

      try {
        await waitForBlockedStatement(
          pid,
          /(?:skill_prerequisites|FROM skills[\s\S]*FOR UPDATE)/u,
          2,
        );
      } finally {
        resume.resolve(null);
        await Promise.all([gate, outcomes]);
      }

      const results = await outcomes;
      const failure = results.find((outcome) => outcome.status === "rejected");

      if (failure?.status === "rejected") {
        throw failure.reason;
      }

      await expect(
        db.query.skillPrerequisites.findMany({ where: { skillId: firstSurvivor.id } }),
      ).resolves.toMatchObject([{ prerequisiteId: secondSurvivor.id }]);

      await expect(
        db.query.skills.findFirst({ where: { id: first.id } }).then(foundRow),
      ).resolves.toMatchObject({ mergedIntoId: firstSurvivor.id });

      await expect(
        db.query.skills.findFirst({ where: { id: second.id } }).then(foundRow),
      ).resolves.toMatchObject({ mergedIntoId: secondSurvivor.id });
    },
  );
});

describe("concurrent prerequisite writes with new endpoints", () => {
  it.each(Array.from({ length: 10 }, (_, index) => index))(
    "locks the new endpoints before either acyclic write inserts (%i)",
    async () => {
      const [a, b, x, y] = await Promise.all(Array.from({ length: 4 }, () => skillFixture()));

      await db.insert(tables.skillPrerequisites).values([
        { prerequisiteId: x!.id, skillId: a!.id },
        { prerequisiteId: y!.id, skillId: b!.id },
      ]);

      const key = crypto.randomUUID();
      const trigger = `prerequisite_gate_${key.replaceAll("-", "")}`;

      await db.execute(
        sql.raw(`CREATE FUNCTION ${trigger}() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN PERFORM pg_advisory_xact_lock_shared(${GATE_NAMESPACE}, hashtext('${key}')); RETURN NEW; END; $$`),
      );

      await db.execute(
        sql.raw(`CREATE TRIGGER ${trigger} BEFORE INSERT ON skill_prerequisites
        FOR EACH ROW WHEN ((NEW.skill_id = '${a!.id}' AND NEW.prerequisite_id = '${b!.id}')
          OR (NEW.skill_id = '${b!.id}' AND NEW.prerequisite_id = '${x!.id}'))
        EXECUTE FUNCTION ${trigger}()`),
      );

      const held = Promise.withResolvers<number>();
      const resume = Promise.withResolvers<null>();

      const gate = db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(${GATE_NAMESPACE}::int, hashtext(${key}))::text`,
        );

        const {
          rows: [backend],
        } = await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

        held.resolve(backend!.pid);
        await resume.promise;
      });

      const pid = await held.promise;

      const outcomes = Promise.allSettled([
        addSkillsPrerequisites(new Map([[a!.id, [x!.id, b!.id]]])),
        addSkillsPrerequisites(new Map([[b!.id, [y!.id, x!.id]]])),
      ]);

      try {
        await waitForBlockedStatement(
          pid,
          /(?:skill_prerequisites|FROM skills[\s\S]*FOR NO KEY UPDATE)/u,
          2,
        );
      } finally {
        resume.resolve(null);
        await Promise.all([gate, outcomes]);
      }

      const results = await outcomes;
      const failure = results.find((outcome) => outcome.status === "rejected");

      if (failure?.status === "rejected") {
        throw failure.reason;
      }

      const edges = await db.query.skillPrerequisites.findMany({
        where: { skillId: { in: [a!.id, b!.id] } },
      });

      expect(
        edges.map(({ skillId, prerequisiteId }) => `${skillId}:${prerequisiteId}`).toSorted(),
      ).toStrictEqual(
        [
          `${a!.id}:${x!.id}`,
          `${a!.id}:${b!.id}`,
          `${b!.id}:${y!.id}`,
          `${b!.id}:${x!.id}`,
        ].toSorted(),
      );
    },
  );
});

describe("parallel curriculum prerequisites", () => {
  it("saves an acyclic graph's prerequisites together without treating incoming edges as rewritten sources", async () => {
    const skills = await Promise.all(Array.from({ length: 3 }, () => skillFixture()));
    const among = new Set(skills.map(({ id }) => id));

    await Promise.all(
      skills.map((skill, index) =>
        addSkillsPrerequisites(new Map([[skill.id, skills.slice(0, index).map(({ id }) => id)]])),
      ),
    );

    await expect(
      db.$count(
        tables.skillPrerequisites,
        matching.skillPrerequisites({ skillId: { in: [...among] } }),
      ),
    ).resolves.toBe(3);
  });
});
