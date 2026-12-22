import { answerBrandProblem } from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getString } from "@zoonk/utils/json";
import { describe, expect, it, vi } from "vitest";
import { approveOnZoonk, brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { loadLessonDocuments } from "../../library/lessons/_utils/lesson-sources";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { giveBrandPage } from "../pages/claim-disputes";
import { answerInSteps, mockAnswer } from "../problems/_test-utils/company-requests";
import { createAnswerCourse } from "../problems/answer-course";
import { startTeamCourse } from "./start-team-course";

const FILE = "sources/team/playbook.pdf";
const SECRET = "Loaner bikes over 900 euros need two initials on the green slip.";

/** A company with a private document and the course its team asked for, its lessons named. */
async function teamCourse() {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;

  const [source, teammate] = await Promise.all([
    sourceFixture({ extractedText: SECRET, organizationId, visibility: "private" }),
    brandMemberFixture({ organizationId, role: "member" }),
    prisma.subscription.create({
      data: { plan: "brand", referenceId: organizationId, status: "active" },
    }),
  ]);

  await prisma.brandDocument.create({
    data: {
      audience: "team",
      organizationId,
      origin: "upload",
      sources: { create: { sourceId: source.id } },
      title: "Workshop playbook.pdf",
      url: FILE,
    },
  });

  const target = { id: crypto.randomUUID(), kind: "team" } as const;

  await prisma.$transaction((tx) =>
    createAnswerCourse({
      asked: {
        language: "en",
        need: { summary: "Lend a bike", title: "Lend a bike" },
        organizationId,
        ownerId: null,
        products: [],
        provenance: null,
        teamId: organizationId,
      },
      target,
      tx,
    }),
  );

  mockAnswer(2);
  const answer = await answerInSteps(target);
  return { answer, organizationId, owner, teammate };
}

/** Someone partway through the first lesson who missed a question, asked about it and practiced. */
async function studied({
  lessonId,
  stepId,
  userId,
}: Record<"lessonId" | "stepId" | "userId", string>) {
  const { id: goalId } = await prisma.goal.findFirstOrThrow({ where: { userId } });
  const session = await studySessionFixture({ goalId, userId });
  const block = { payload: { title: SECRET }, sessionId: session.id };

  const missed = await prisma.mistake.create({
    data: { snapshot: { question: SECRET }, stepId, userId },
  });

  // They asked for a lesson about it, and missed a question there too.
  const own = { ownerId: userId, visibility: "private" } as const;
  const skill = await skillFixture({ ...own, id: missed.id });
  const lesson = await libraryLessonFixture({ ...own, title: SECRET });

  const [ownStep] = await Promise.all([
    libraryStepFixture({ lessonId: lesson.id }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
  ]);

  await Promise.all([
    prisma.mistake.create({ data: { snapshot: { question: SECRET }, stepId: ownStep.id, userId } }),
    studySessionBlockFixture({ ...block, lessonId, position: 0 }),
    studySessionBlockFixture({ ...block, position: 1 }),
    learningEventFixture({ contentIds: { lessonId }, titleSnapshot: SECRET, userId }),
    learningEventFixture({ goalId, titleSnapshot: SECRET, userId }),
    prisma.lessonQuestionThread.create({ data: { libraryLessonId: lessonId, userId } }),
  ]);
}

async function readHistory(userId: string) {
  const [lessons, mistakes, threads, events, blocks] = await Promise.all([
    prisma.lesson.count({ where: { ownerId: userId } }),
    prisma.mistake.count({ where: { userId } }),
    prisma.lessonQuestionThread.count({ where: { userId } }),
    prisma.learningEvent.findMany({ where: { userId } }),
    prisma.studySessionBlock.findMany({ where: { session: { userId } } }),
  ]);

  return {
    lessons,
    mistakes,
    sessionTitles: blocks.map((block) => getString(block.payload, "title")),
    threads,
    titles: events.map((event) => event.titleSnapshot),
  };
}

describe(startTeamCourse, () => {
  it("writes from the team's documents, for the team alone", async () => {
    const { answer, organizationId } = await teamCourse();

    const { material, sources } = await loadLessonDocuments({
      chapterId: answer.chapterId,
      courseId: answer.courseId,
      lessonId: answer.lessonIds[0] ?? "",
      query: "Lend a bike",
    });

    expect([...material, ...sources].map((page) => page.text)).toStrictEqual([SECRET]);
    expect(JSON.stringify(vi.mocked(answerBrandProblem).mock.lastCall)).toContain(SECRET);

    expect(vi.mocked(answerBrandProblem).mock.lastCall?.[0].analytics).toMatchObject({
      contentScope: "personal",
    });

    const team = { organizationId, ownerId: null, visibility: "private" };

    const [course, chapter, lessons, skills] = await Promise.all([
      prisma.course.findUniqueOrThrow({ where: { id: answer.courseId } }),
      prisma.chapter.findUniqueOrThrow({ where: { id: answer.chapterId } }),
      prisma.lesson.findMany({ where: { id: { in: answer.lessonIds } } }),
      prisma.skill.findMany({
        where: { lessons: { some: { lessonId: { in: answer.lessonIds } } } },
      }),
    ]);

    expect(course).toMatchObject({ organizationId, userId: null, visibility: "private" });

    const written = [chapter, ...lessons, ...skills].map((row) => ({
      organizationId: row.organizationId,
      ownerId: row.ownerId,
      visibility: row.visibility,
    }));

    expect(written).toStrictEqual(Array.from({ length: 5 }, () => team));
  });

  it("opens for its members only", async () => {
    const { answer, organizationId, teammate } = await teamCourse();
    const elsewhere = await brandSiteFixture();
    const input = { courseId: answer.courseId, organizationId };

    await signInAs(elsewhere.owner);

    await expect(startTeamCourse(input)).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(teammate.user);
    const started = await startTeamCourse(input);

    expect(started).toMatchObject({ needsConsent: true, status: "created" });

    await expect(startTeamCourse(input)).resolves.toMatchObject({
      goal: "goal" in started ? started.goal : null,
      status: "existing",
    });
  });

  it("is gone the moment someone leaves, for them alone", async () => {
    const { answer, organizationId, owner, teammate } = await teamCourse();
    const input = { courseId: answer.courseId, organizationId };

    await signInAs(owner);
    await startTeamCourse(input);
    await signInAs(teammate.user);
    await startTeamCourse(input);

    const [lessonId = ""] = answer.lessonIds;
    const { id: stepId } = await libraryStepFixture({ lessonId });

    await Promise.all(
      [owner, teammate.user].map((user) => studied({ lessonId, stepId, userId: user.id })),
    );

    await expect(
      approveOnZoonk({
        action: { input: { memberId: teammate.member.id }, kind: "removeMember" },
        organizationId,
        owner,
      }),
    ).resolves.toMatchObject({ status: "done" });

    await expect(prisma.goal.findMany({ where: { organizationId } })).resolves.toMatchObject([
      { userId: owner.id },
    ]);

    // The time and score of what they did stay; the team's words in it don't.
    await expect(readHistory(teammate.user.id)).resolves.toStrictEqual({
      lessons: 0,
      mistakes: 0,
      sessionTitles: [null, null],
      threads: 0,
      titles: [null, null],
    });

    await expect(readHistory(owner.id)).resolves.toStrictEqual({
      lessons: 1,
      mistakes: 2,
      sessionTitles: [SECRET, SECRET],
      threads: 1,
      titles: [SECRET, SECRET],
    });

    await signInAs(teammate.user);

    await expect(startTeamCourse(input)).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe(giveBrandPage, () => {
  it("leaves the next owner nothing of what the last team kept to itself", async () => {
    const { answer, organizationId, owner } = await teamCourse();

    const [stranger, page] = await Promise.all([
      userFixture(),
      prisma.course.findFirstOrThrow({ where: { organizationId, visibility: "public" } }),
    ]);

    await signInAs(owner);

    const archived = await publishBrandChanges({
      input: { fixes: [{ changes: [{ archive: true, id: answer.courseId, model: "Course" }] }] },
      organizationId,
    });

    expect(archived).toMatchObject({ status: "published" });

    const given = await prisma.$transaction((tx) =>
      giveBrandPage({ organizationId, proof: "dns", tx, userId: stranger.id }),
    );

    expect(given).toStrictEqual({ before: [owner.email, expect.any(String)], files: [FILE] });

    await signInAs(stranger);

    await expect(
      undoBrandChanges({
        input: { batchId: "batchId" in archived ? archived.batchId : "" },
        organizationId,
      }),
    ).resolves.not.toMatchObject({ status: "published" });

    const team = { organizationId, visibility: "private" } as const;

    const left = await Promise.all([
      prisma.brandDocument.count({ where: { audience: "team", organizationId } }),
      prisma.source.count({ where: team }),
      prisma.course.count({ where: team }),
      prisma.chapter.count({ where: team }),
      prisma.lesson.count({ where: team }),
      prisma.skill.count({ where: team }),
      prisma.contentFix.count({ where: { organizationId } }),
    ]);

    expect(left).toStrictEqual([0, 0, 0, 0, 0, 0, 0]);
    await expect(prisma.course.findUnique({ where: { id: page.id } })).resolves.not.toBeNull();
  });
});
