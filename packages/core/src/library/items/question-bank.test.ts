import { prisma } from "@zoonk/db";
import { companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { mergeSkills } from "../../_test-utils/merge-skills";
import { loadCheckpointCandidates } from "../../checkpoints/_utils/checkpoint-candidates";
import { loadPlacementItems } from "../../learner/placement/_utils/placement-bank-items";
import { loadClaimCapsules } from "../../sessions/_utils/claim-capsules";
import { loadPracticeItems } from "../../sessions/_utils/load-practice";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { loadQuestionBank } from "./load-question-bank";
import { type QuestionBank, getQuestionOwner } from "./question-bank";

const NOW = new Date("2026-12-10T12:00:00Z");
const TIME_ZONE = "UTC";
const TODAY = getDateInTimeZone({ date: NOW, timeZone: TIME_ZONE });
const AUDIENCE = { examBlueprintId: null, field: null, picks: [1] };

/** Two companies and the library each teach the same skill, with a question of their own. */
async function sharedSkill() {
  const [skill, paper, harbor, user] = await Promise.all([
    skillFixture(),
    brandFixture({ name: "Papertrail Ledger" }),
    brandFixture({ name: "Harbor Books" }),
    userFixture(),
  ]);

  const teach = (organizationId: string | null) =>
    companyCourseFixture({ organizationId, skillIds: [skill.id] });

  const [fromPaper, fromHarbor, fromLibrary] = await Promise.all([
    teach(paper.id),
    teach(harbor.id),
    teach(null),
  ]);

  await learnerSkillFixture({
    due: new Date("2026-12-01T00:00:00Z"),
    lastReviewedAt: new Date("2026-11-20T00:00:00Z"),
    reps: 2,
    skillId: skill.id,
    userId: user.id,
  });

  return { fromHarbor, fromLibrary, fromPaper, harbor, paper, skill, user };
}

async function bankOf({
  courseId,
  skills = [],
  userId,
}: {
  courseId: string | null;
  skills?: { courseIds: string[]; skillId: string }[];
  userId: string;
}) {
  const goal = await goalFixture({ primaryCourseId: courseId, userId });

  await planFixture({
    goalId: goal.id,
    graph: { skills: skills.map((skill) => ({ ...skill, lessons: 1, name: "Test", round: 0 })) },
  });

  return loadQuestionBank({ goal });
}

async function listPicks({
  bank,
  skillIds,
  userId,
}: {
  bank: QuestionBank;
  skillIds: string[];
  userId: string;
}) {
  const horizon = getReviewHorizon({ localDate: TODAY, timeZone: TIME_ZONE });

  const [checkpoint, placement, practice, review, claims] = await Promise.all([
    loadCheckpointCandidates({ bank, examBlueprintId: null, skillIds, userId }),
    loadPlacementItems({ bank, examBlueprintId: null, skillIds, userId }),
    loadPracticeItems({
      ...AUDIENCE,
      bank,
      difficultyBias: "standard",
      excludeItemIds: new Set(),
      includeUnstudied: true,
      maxMinutes: 60,
      now: NOW,
      skillIds,
      typed: false,
      userId,
    }),
    loadReviewCapsules({
      ...AUDIENCE,
      bank,
      cap: 10,
      horizon,
      netScoring: false,
      planLessons: [],
      skillIds,
      userId,
    }),
    loadClaimCapsules({
      ...AUDIENCE,
      bank,
      claimSkillIds: skillIds,
      planLessons: [],
      recordingReview: { skillIds: [], todayStart: horizon.todayStart },
      userId,
    }),
  ]);

  return {
    checkpoint: checkpoint.map((item) => item.id),
    claims: claims.flatMap((capsule) => capsule.itemIds),
    placement: placement.map((item) => item.id),
    practice: practice.map((item) => item.itemId),
    review: review.flatMap((capsule) => capsule.itemIds),
    reviewLessons: review.map((capsule) => capsule.lessonId),
  };
}

function everywhere(taught: Awaited<ReturnType<typeof companyCourseFixture>>) {
  const ids = taught.lessons.map(({ item }) => item.id);

  return {
    checkpoint: ids,
    claims: ids,
    placement: ids,
    practice: ids,
    review: ids,
    reviewLessons: taught.lessons.map(({ lesson }) => lesson.id),
  };
}

describe(loadQuestionBank, () => {
  it("asks each plan only its own course's questions on a skill two companies and the library teach", async () => {
    const { fromHarbor, fromLibrary, fromPaper, skill, user } = await sharedSkill();

    for (const taught of [fromPaper, fromHarbor, fromLibrary]) {
      // oxlint-disable-next-line no-await-in-loop -- Each course reads the same learner's skill in turn.
      const bank = await bankOf({ courseId: taught.course.id, userId: user.id });

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(
        listPicks({ bank, skillIds: [skill.id], userId: user.id }),
      ).resolves.toStrictEqual(everywhere(taught));
    }

    await expect(
      prisma.learnerSkill.count({ where: { skillId: skill.id, userId: user.id } }),
    ).resolves.toBe(1);
  });

  it("asks a plan across a company's course and the library's each skill from the course that teaches it", async () => {
    const { fromLibrary, fromPaper, paper, skill, user } = await sharedSkill();
    const general = await skillFixture();

    const [libraryItem] = await Promise.all([
      itemFixture({ skillId: general.id }),
      itemFixture({ organizationId: paper.id, skillId: general.id }),
    ]);

    const bank = await bankOf({
      courseId: fromLibrary.course.id,
      skills: [
        { courseIds: [fromPaper.course.id], skillId: skill.id },
        { courseIds: [fromLibrary.course.id], skillId: general.id },
      ],
      userId: user.id,
    });

    const picks = await listPicks({ bank, skillIds: [skill.id, general.id], userId: user.id });

    expect(new Set(picks.checkpoint)).toStrictEqual(
      new Set([fromPaper.lessons[0]?.item.id, libraryItem.id]),
    );
  });

  it("keeps a skill's company once the skill is merged into another", async () => {
    const { fromLibrary, fromPaper, skill, user } = await sharedSkill();
    const survivor = await skillFixture();

    await prisma.learnerSkill.deleteMany({ where: { skillId: skill.id } });
    await mergeSkills({ duplicateId: skill.id, survivorId: survivor.id });

    const bank = await bankOf({
      courseId: fromLibrary.course.id,
      skills: [{ courseIds: [fromPaper.course.id], skillId: skill.id }],
      userId: user.id,
    });

    const { checkpoint } = await listPicks({ bank, skillIds: [survivor.id], userId: user.id });

    expect(checkpoint).toStrictEqual([fromPaper.lessons[0]?.item.id]);
  });

  it("asks a team's question only to its members, and never again once they leave", async () => {
    const { fromPaper, paper, skill, user: customer } = await sharedSkill();
    const colleague = await userFixture();

    const [team] = await Promise.all([
      companyCourseFixture({
        organizationId: paper.id,
        skillIds: [skill.id],
        visibility: "private",
      }),
      prisma.member.create({ data: { organizationId: paper.id, userId: colleague.id } }),
    ]);

    const ask = async (courseId: string, userId: string) => {
      const bank = await bankOf({ courseId, userId });
      const { checkpoint } = await listPicks({ bank, skillIds: [skill.id], userId });
      return checkpoint;
    };

    const teamItemId = team.lessons[0]?.item.id;

    await expect(ask(fromPaper.course.id, customer.id)).resolves.not.toContain(teamItemId);
    await expect(ask(team.course.id, colleague.id)).resolves.toContain(teamItemId);

    await prisma.member.deleteMany({ where: { userId: colleague.id } });

    await expect(ask(team.course.id, colleague.id)).resolves.not.toContain(teamItemId);
  });

  it("keeps a question for the team when a team course teaches its skill beside a public one", async () => {
    const [{ id: organizationId }, user] = await Promise.all([brandFixture(), userFixture()]);

    const [open, team] = await Promise.all([
      companyCourseFixture({ lessons: 1, organizationId }),
      companyCourseFixture({ lessons: 1, organizationId, visibility: "private" }),
    ]);

    const both = await skillFixture();

    const [openSkill, teamSkill, bothSkill] = [
      open.lessons[0]?.skillId ?? "",
      team.lessons[0]?.skillId ?? "",
      both.id,
    ];

    const bank = await bankOf({
      courseId: open.course.id,
      skills: [
        { courseIds: [open.course.id], skillId: openSkill },
        { courseIds: [team.course.id], skillId: teamSkill },
        { courseIds: [team.course.id, open.course.id], skillId: bothSkill },
      ],
      userId: user.id,
    });

    expect(
      [openSkill, teamSkill, bothSkill].map((skillId) => getQuestionOwner(bank, skillId)),
    ).toStrictEqual([
      { organizationId, teamOnly: false },
      { organizationId, teamOnly: true },
      { organizationId, teamOnly: true },
    ]);
  });

  it.each(["public", "private"] as const)(
    "keeps merged skills' questions for the team when a team course teaches either, on a %s main course",
    async (visibility) => {
      const [{ id: organizationId }, user] = await Promise.all([brandFixture(), userFixture()]);

      const [open, team] = await Promise.all([
        companyCourseFixture({ lessons: 1, organizationId }),
        companyCourseFixture({ lessons: 1, organizationId, visibility: "private" }),
      ]);

      const openSkill = open.lessons[0]?.skillId ?? "";
      const teamSkill = team.lessons[0]?.skillId ?? "";
      await mergeSkills({ duplicateId: openSkill, survivorId: teamSkill });

      const bank = await bankOf({
        courseId: visibility === "public" ? open.course.id : team.course.id,
        skills: [
          { courseIds: [open.course.id], skillId: openSkill },
          { courseIds: [team.course.id], skillId: teamSkill },
        ],
        userId: user.id,
      });

      expect(
        [openSkill, teamSkill].map((skillId) => getQuestionOwner(bank, skillId)),
      ).toStrictEqual([
        { organizationId, teamOnly: true },
        { organizationId, teamOnly: true },
      ]);
    },
  );

  it("gives a question on a skill several owners teach to the team, then the main course, in any order", async () => {
    const [paper, harbor, skill, user] = await Promise.all([
      brandFixture(),
      brandFixture(),
      skillFixture(),
      userFixture(),
    ]);

    const teach = (organizationId: string | null, visibility: "private" | "public") =>
      companyCourseFixture({ organizationId, skillIds: [skill.id], visibility });

    const [library, open, team] = await Promise.all([
      teach(null, "public"),
      teach(paper.id, "public"),
      teach(harbor.id, "private"),
    ]);

    const ownersOf = async (courses: { course: { id: string } }[]) => {
      const ids = courses.map(({ course }) => course.id);

      const banks = await Promise.all(
        [ids, ids.toReversed()].map((courseIds) =>
          bankOf({
            courseId: library.course.id,
            skills: [{ courseIds, skillId: skill.id }],
            userId: user.id,
          }),
        ),
      );

      return banks.map((bank) => getQuestionOwner(bank, skill.id));
    };

    const teamOwner = { organizationId: harbor.id, teamOnly: true };
    const libraryOwner = { organizationId: null, teamOnly: false };

    await expect(ownersOf([library, open, team])).resolves.toStrictEqual([teamOwner, teamOwner]);
    await expect(ownersOf([open, library])).resolves.toStrictEqual([libraryOwner, libraryOwner]);
  });

  it("reads what the previous release wrote in a company's course as the company's", async () => {
    const { fromLibrary, fromPaper, skill, user } = await sharedSkill();
    const [written] = fromPaper.lessons;

    await Promise.all([
      prisma.lesson.update({ data: { organizationId: null }, where: { id: written?.lesson.id } }),
      prisma.chapter.update({
        data: { organizationId: null },
        where: { id: fromPaper.chapter.id },
      }),
      prisma.item.update({ data: { organizationId: null }, where: { id: written?.item.id } }),
    ]);

    for (const taught of [fromPaper, fromLibrary]) {
      // oxlint-disable-next-line no-await-in-loop -- Each course reads the same learner's skill in turn.
      const bank = await bankOf({ courseId: taught.course.id, userId: user.id });

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(
        listPicks({ bank, skillIds: [skill.id], userId: user.id }),
      ).resolves.toStrictEqual(everywhere(taught));
    }
  });
});
