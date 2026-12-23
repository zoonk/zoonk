import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { answerExplanationFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";

export function subscribe(organizationId: string) {
  return prisma.subscription.create({
    data: { plan: "brand", referenceId: organizationId, status: "active" },
  });
}

/** A subscribed company with one of everything its team can change. */
export async function companyWorld() {
  const site = await brandSiteFixture();
  const organizationId = site.organization.id;
  const courseId = site.answer.course.id;
  const [first, second] = site.answer.lessons;

  if (!first || !second) {
    throw new Error("Expected two lessons");
  }

  const chapter = await libraryChapterFixture({
    homeCourseId: courseId,
    organizationId,
    outlineStatus: "completed",
    title: "Getting paid faster",
  });

  const [document, opening, otherProblem, extra, bankItem, asset, steps] = await Promise.all([
    prisma.brandDocument.create({
      data: {
        organizationId,
        origin: "site",
        // Read already, so it isn't one of the few the daily sweep lists.
        state: "ready",
        title: "Help center",
        url: "https://help.example",
      },
    }),
    prisma.brandOpening.create({
      data: {
        applyUrl: "https://jobs.example/support",
        organizationId,
        slug: `support-${randomUUID()}`,
        title: "Support specialist",
      },
    }),
    prisma.brandProblem.create({
      data: {
        answerable: false,
        identityKey: randomUUID(),
        language: site.problem.language,
        organizationId,
        summary: "Customers pay weeks late.",
        title: "Customers never pay on time",
      },
    }),
    companyCourseFixture({ lessons: 1, organizationId, title: "Late payments" }),
    itemFixture({ organizationId, skillId: first.skillId }),
    mediaAssetFixture(),
    prisma.step.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: first.lesson.id, ...CURRENT_STEPS },
    }),
    courseChapterFixture({ chapterId: chapter.id, courseId, position: 1 }),
    subscribe(organizationId),
    prisma.brandPage.create({
      data: {
        example: "receber dos clientes em dia",
        language: "pt",
        organizationId,
        question: "O que atrasa suas faturas?",
      },
    }),
  ]);

  const otherChapterLessonId = extra.lessons[0]?.lesson.id ?? "";

  await chapterLessonFixture({
    chapterId: chapter.id,
    lessonId: otherChapterLessonId,
    position: 0,
  });

  const [hook, explanation, worked, check] = steps;

  if (!hook || !explanation || !worked || !check) {
    throw new Error("Expected a hook, an explanation, a worked example and a check");
  }

  const elsewhere = await prisma.step.findFirstOrThrow({
    where: { kind: "check", lessonId: second.lesson.id, ...CURRENT_STEPS },
  });

  const [answer, buddyAnswer] = await Promise.all([
    answerExplanationFixture({ stepId: elsewhere.id }),
    prisma.tutorSharedAnswer.create({
      data: {
        answer: "Send it the same day.",
        model: "test",
        promptVersion: "test",
        question: "Explain it more simply",
        runId: "test",
        stepId: elsewhere.id,
        suggestion: "simpler",
      },
    }),
    prisma.step.update({ data: { mediaAssetId: asset.id }, where: { id: worked.id } }),
  ]);

  return {
    ...site,
    answerExplanation: answer,
    bankItem,
    buddyAnswer,
    chapterId: site.answer.chapter.id,
    courseId,
    document,
    lessonId: first.lesson.id,
    opening,
    organizationId,
    otherChapterId: chapter.id,
    otherChapterLessonId,
    otherLessonId: second.lesson.id,
    otherProblem,
    screens: { check, explanation, hook, worked },
    stepIds: steps.map((step) => step.id),
  };
}

export type CompanyWorld = Awaited<ReturnType<typeof companyWorld>>;

/** What people can see of a company's content, without ids or dates, to compare before and after. */
export async function readCompanyView({ organizationId }: Pick<CompanyWorld, "organizationId">) {
  const [organization, courses, products, documents, openings, items, problems] = await Promise.all(
    [
      prisma.organization.findUniqueOrThrow({
        select: {
          brandPages: {
            orderBy: { language: "asc" },
            select: { example: true, productLines: true, question: true },
          },
          brandSite: { select: { color: true, languages: true } },
          name: true,
        },
        where: { id: organizationId },
      }),
      prisma.course.findMany({
        orderBy: { title: "asc" },
        select: {
          courseChapters: {
            orderBy: { position: "asc" },
            select: {
              chapter: {
                select: {
                  lessons: {
                    orderBy: { position: "asc" },
                    select: {
                      lesson: {
                        select: {
                          _count: { select: { skills: true } },
                          steps: {
                            orderBy: { position: "asc" },
                            select: {
                              answerExplanations: { select: { explanation: true } },
                              content: true,
                              mediaAssetId: true,
                              sharedTutorAnswers: { select: { answer: true } },
                            },
                            where: CURRENT_STEPS,
                          },
                          title: true,
                        },
                      },
                    },
                  },
                  title: true,
                },
              },
            },
          },
          title: true,
        },
        where: { archivedAt: null, isPublished: true, organizationId },
      }),
      prisma.product.findMany({
        orderBy: { name: "asc" },
        select: { description: true, name: true },
        where: { archivedAt: null, organizationId },
      }),
      prisma.brandDocument.findMany({
        orderBy: { title: "asc" },
        select: { title: true },
        where: { archivedAt: null, organizationId },
      }),
      prisma.brandOpening.findMany({
        orderBy: { title: "asc" },
        select: { title: true },
        where: { organizationId, status: "open" },
      }),
      prisma.item.findMany({
        orderBy: { id: "asc" },
        select: { content: true },
        where: { organizationId, retiredAt: null },
      }),
      prisma.brandProblem.findMany({
        orderBy: { title: "asc" },
        select: { mergedInto: { select: { title: true } }, title: true },
        where: { organizationId },
      }),
    ],
  );

  return { courses, documents, items, openings, organization, problems, products };
}
