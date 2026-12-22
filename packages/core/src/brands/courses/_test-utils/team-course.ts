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
import { getString } from "@zoonk/utils/json";
import { brandMemberFixture } from "../../../_test-utils/brand-member";
import { answerInSteps, mockAnswer } from "../../problems/_test-utils/company-requests";
import { createAnswerCourse } from "../../problems/answer-course";

export const FILE = "sources/team/playbook.pdf";
export const SECRET = "Loaner bikes over 900 euros need two initials on the green slip.";

/** A company with a private document and the course its team asked for, its lessons named. */
export async function teamCourse() {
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
export async function studied({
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

export async function readHistory(userId: string) {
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
