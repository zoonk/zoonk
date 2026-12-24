import { countRows, found, or, prisma } from "@zoonk/db";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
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
        prisma.orm.public.Skill.where({ id: duplicate.id }).firstOrThrow(),
        prisma.orm.public.LearnerSkill.where((row) => row.userId.in([onlyDuplicate.id, both.id]))
          .orderBy((row) => row.reps.asc())
          .all(),
        prisma.orm.public.Attempt.where({ id: attempt.id }).firstOrThrow(),
        prisma.orm.public.Mistake.where({ userId: onlyDuplicate.id }).all(),
        prisma.orm.public.Item.where({ id: item.id }).firstOrThrow(),
        prisma.orm.public.LessonSkill.where({ lessonId: lesson.id }).all(),
        prisma.orm.public.SkillPrerequisite.where((row) =>
          or(row.skillId.eq(survivor.id), row.prerequisiteId.eq(survivor.id)),
        ).all(),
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
      countRows(prisma.orm.public.LearnerSkill.where({ skillId: duplicate.id })),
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
      prisma.orm.public.LearnerSkill.where({ userId: user.id }).all(),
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
      found(
        prisma.orm.public.Skill.where({ id: survivor.id }).updateAll({ mergedIntoId: root.id }),
      ),
      found(
        prisma.orm.public.Skill.where({ id: earlier.id }).updateAll({ mergedIntoId: duplicate.id }),
      ),
    ]);

    const merge = await signInAdmin();

    await expect(
      merge({ duplicateId: duplicate.id, survivorId: survivor.id }),
    ).resolves.toMatchObject({ status: "merged", survivorId: root.id });

    await expect(
      prisma.orm.public.Skill.where((row) => row.id.in([duplicate.id, earlier.id])).all(),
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

    await found(
      prisma.orm.public.Skill.where({ id: looped.id }).updateAll({ mergedIntoId: english.id }),
    );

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
      prisma.orm.public.Skill.where({ id: english.id }).firstOrThrow(),
    ).resolves.toMatchObject({ mergedIntoId: null });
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
      prisma.orm.public.Skill.where({ id: duplicate.id }).firstOrThrow(),
    ).resolves.toMatchObject({ mergedIntoId: null });
  });
});
