import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import {
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { mergeSkillForAdmin } from "./merge-skill";

/** Signs staff in and returns their merge, approved with their passkey as Admin does. */
async function signInAdmin() {
  const { key } = await signInStaffWithPasskey();

  return (skills: { duplicateId: string; survivorId: string }) =>
    withApproval(key, (approval) => mergeSkillForAdmin({ ...skills, approval }));
}

describe(mergeSkillForAdmin, () => {
  it("moves learners' mastery, answers and the lessons that teach it to the surviving skill", async () => {
    const [duplicate, survivor, prerequisite, dependent, onlyDuplicate, both, lesson] =
      await Promise.all([
        skillFixture(),
        skillFixture(),
        skillFixture(),
        skillFixture(),
        userFixture(),
        userFixture(),
        libraryLessonFixture(),
      ]);

    const helpedAt = new Date("2026-11-20T12:00:00Z");

    const [item] = await Promise.all([
      itemFixture({ skillId: duplicate.id }),
      learnerSkillFixture({
        reps: 4,
        skillId: duplicate.id,
        state: "solid",
        userId: onlyDuplicate.id,
      }),
      learnerSkillFixture({ reps: 6, skillId: duplicate.id, state: "solid", userId: both.id }),
      learnerSkillFixture({
        helpedAt,
        reps: 1,
        skillId: survivor.id,
        state: "learning",
        userId: both.id,
      }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: duplicate.id }),
      skillPrerequisiteFixture({ prerequisiteId: prerequisite.id, skillId: duplicate.id }),
      skillPrerequisiteFixture({ prerequisiteId: duplicate.id, skillId: dependent.id }),
      skillPrerequisiteFixture({ prerequisiteId: survivor.id, skillId: duplicate.id }),
    ]);

    const attempt = await attemptFixture({ skillId: duplicate.id, userId: onlyDuplicate.id });

    await mistakeFixture({
      attemptId: attempt.id,
      skillId: duplicate.id,
      userId: onlyDuplicate.id,
    });

    const merge = await signInAdmin();

    await expect(
      merge({ duplicateId: duplicate.id, survivorId: survivor.id }),
    ).resolves.toStrictEqual({ learners: 2, status: "merged", survivorId: survivor.id });

    const [merged, learnerSkills, movedAttempt, mistakes, movedItem, lessonSkills, edges] =
      await Promise.all([
        db.query.skills.findFirst({ where: { id: duplicate.id } }).then(foundRow),
        db.query.learnerSkills.findMany({
          orderBy: { reps: "asc" },
          where: { userId: { in: [onlyDuplicate.id, both.id] } },
        }),
        db.query.attempts.findFirst({ where: { id: attempt.id } }).then(foundRow),
        db.query.mistakes.findMany({ where: { userId: onlyDuplicate.id } }),
        db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
        db.query.lessonSkills.findMany({ where: { lessonId: lesson.id } }),
        db.query.skillPrerequisites.findMany({
          where: { OR: [{ skillId: survivor.id }, { prerequisiteId: survivor.id }] },
        }),
      ]);

    expect(merged.mergedIntoId).toBe(survivor.id);

    expect(learnerSkills).toMatchObject([
      { reps: 4, skillId: survivor.id, userId: onlyDuplicate.id },
      { helpedAt, reps: 6, skillId: survivor.id, userId: both.id },
    ]);

    expect(movedAttempt.skillId).toBe(survivor.id);
    expect(mistakes).toMatchObject([{ skillId: survivor.id }]);
    expect(movedItem.skillId).toBe(survivor.id);
    expect(lessonSkills).toMatchObject([{ skillId: survivor.id }]);

    expect(edges).toHaveLength(2);

    expect(edges).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ prerequisiteId: prerequisite.id, skillId: survivor.id }),
        expect.objectContaining({ prerequisiteId: survivor.id, skillId: dependent.id }),
      ]),
    );

    await expect(
      db.$count(tables.learnerSkills, eq(tables.learnerSkills.skillId, duplicate.id)),
    ).resolves.toBe(0);
  });

  it("keeps the survivor's row when the learner reviewed it more", async () => {
    const [duplicate, survivor, user] = await Promise.all([
      skillFixture(),
      skillFixture(),
      userFixture(),
    ]);

    await Promise.all([
      learnerSkillFixture({ reps: 1, skillId: duplicate.id, userId: user.id }),
      learnerSkillFixture({ reps: 5, skillId: survivor.id, state: "mastered", userId: user.id }),
    ]);

    const merge = await signInAdmin();
    await merge({ duplicateId: duplicate.id, survivorId: survivor.id });

    await expect(
      db.query.learnerSkills.findMany({ where: { userId: user.id } }),
    ).resolves.toMatchObject([{ reps: 5, skillId: survivor.id, state: "mastered" }]);
  });

  it("merges into the skill a merged survivor points at, and repoints earlier merges", async () => {
    const [duplicate, earlier, survivor, root] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    await Promise.all([
      db
        .update(tables.skills)
        .set({ mergedIntoId: root.id })
        .where(eq(tables.skills.id, survivor.id)),
      db
        .update(tables.skills)
        .set({ mergedIntoId: duplicate.id })
        .where(eq(tables.skills.id, earlier.id)),
    ]);

    const merge = await signInAdmin();

    await expect(
      merge({ duplicateId: duplicate.id, survivorId: survivor.id }),
    ).resolves.toMatchObject({ status: "merged", survivorId: root.id });

    await expect(
      db.query.skills.findMany({ where: { id: { in: [duplicate.id, earlier.id] } } }),
    ).resolves.toStrictEqual([
      expect.objectContaining({ mergedIntoId: root.id }),
      expect.objectContaining({ mergedIntoId: root.id }),
    ]);
  });

  it("refuses merges that would mix audiences, languages or loop", async () => {
    const owner = await userFixture();

    const [english, portuguese, privateSkill, looped] = await Promise.all([
      skillFixture(),
      skillFixture({ language: "pt" }),
      skillFixture({ ownerId: owner.id, visibility: "private" }),
      skillFixture(),
    ]);

    await db
      .update(tables.skills)
      .set({ mergedIntoId: english.id })
      .where(eq(tables.skills.id, looped.id));

    const merge = await signInAdmin();

    const results = await Promise.all([
      merge({ duplicateId: english.id, survivorId: english.id }),
      merge({ duplicateId: english.id, survivorId: portuguese.id }),
      merge({ duplicateId: english.id, survivorId: privateSkill.id }),
      merge({ duplicateId: english.id, survivorId: looped.id }),
      merge({ duplicateId: looped.id, survivorId: portuguese.id }),
    ]);

    expect(results).toStrictEqual(Array.from({ length: 5 }, () => ({ status: "invalid" })));

    await expect(
      db.query.skills.findFirst({ where: { id: english.id } }).then(foundRow),
    ).resolves.toMatchObject({ mergedIntoId: null });
  });

  it("refuses merging another company's skill or one written for another country", async () => {
    const [acme, lumen] = await Promise.all([organizationFixture(), organizationFixture()]);

    const [acmes, lumens, british, american] = await Promise.all([
      skillFixture({ organizationId: acme.id, visibility: "private" }),
      skillFixture({ organizationId: lumen.id, visibility: "private" }),
      skillFixture({ country: "GB" }),
      skillFixture({ country: "US" }),
    ]);

    const merge = await signInAdmin();

    await expect(
      Promise.all([
        merge({ duplicateId: acmes.id, survivorId: lumens.id }),
        merge({ duplicateId: british.id, survivorId: american.id }),
      ]),
    ).resolves.toStrictEqual([{ status: "invalid" }, { status: "invalid" }]);

    await expect(
      db.query.skills.findMany({
        columns: { mergedIntoId: true },
        where: { id: { in: [acmes.id, british.id] } },
      }),
    ).resolves.toStrictEqual([{ mergedIntoId: null }, { mergedIntoId: null }]);
  });

  it("is only for staff who approve it with their passkey", async () => {
    const [duplicate, survivor, learner] = await Promise.all([
      skillFixture(),
      skillFixture(),
      userFixture(),
    ]);

    const merge = () => mergeSkillForAdmin({ duplicateId: duplicate.id, survivorId: survivor.id });

    mockSession(null);

    await expect(merge()).resolves.toStrictEqual({ status: "unauthorized" });

    mockSession(learner.id);

    await expect(merge()).resolves.toStrictEqual({ status: "forbidden" });

    await signInStaffWithPasskey();

    await expect(merge()).resolves.toMatchObject({ status: "approvalNeeded" });

    await expect(
      db.query.skills.findFirst({ where: { id: duplicate.id } }).then(foundRow),
    ).resolves.toMatchObject({ mergedIntoId: null });
  });
});
