import { randomUUID } from "node:crypto";
import { type Organization, prisma } from "@zoonk/db";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { answerExplanationFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { getAcademy } from "../brands/academy/get-academy";
import { COMPANY_WRITER } from "../library/courses/whole-course";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { companyAcademy } from "./company-academy";

export function subscribe(organizationId: string) {
  return prisma.subscription.create({
    data: { plan: "brand", referenceId: organizationId, status: "active" },
  });
}

const CHAPTER_MAP = {
  branches: ["Ask", "Remind", "Get paid"].map((title) => ({
    drawing: "an envelope",
    explanation: "Do it early.",
    points: ["The same day"],
    title,
  })),
  centralIdea: "Money you earned",
  comparison: null,
  summary: "Ask early and kindly.",
  title: "Getting paid faster",
};

/** Another website of the company's, just read, with one product its page doesn't have. */
async function secondWebsite({ domain, id }: Pick<Organization, "domain" | "id">) {
  const source = await sourceFixture();
  const url = `https://shop.${domain ?? ""}`;

  return prisma.brandDocument.create({
    data: {
      findings: {
        products: [
          {
            customersKnow: "They sell to other companies.",
            key: "P1",
            lines: { en: "Pays you back for a trip.", pt: "Devolve o que você gastou na viagem." },
            name: "Papertrail Travel",
            sourceId: source.id,
            website: url,
          },
        ],
        revision: "reading",
      },
      organizationId: id,
      origin: "site",
      state: "ready",
      title: "Shop",
      url,
    },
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
        line: "Faturas para quem trabalha por conta própria.",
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

  const [answer] = await Promise.all([
    answerExplanationFixture({ model: COMPANY_WRITER, stepId: elsewhere.id }),
    prisma.step.update({ data: { mediaAssetId: asset.id }, where: { id: worked.id } }),
    // Our AI's, for what someone typed.
    answerExplanationFixture({ stepId: elsewhere.id }),
  ]);

  const provenance = { model: "test", promptVersion: "test", runId: "test" };

  const [buddyAnswer, chapterMap, drawing] = await Promise.all([
    prisma.tutorSharedAnswer.create({
      data: {
        ...provenance,
        answer: "An unpaid invoice is money you already earned.",
        question: "simpler",
        stepId: worked.id,
        suggestion: "simpler",
      },
    }),
    prisma.chapterMindMap.create({
      data: { chapterId: chapter.id, language: "en", status: "completed", structure: CHAPTER_MAP },
    }),
    prisma.tutorFigure.create({
      data: {
        ...provenance,
        content: {
          fields: { headings: ["When", "What"], rows: [["Day 1", "Invoice sent"]] },
          template: "table",
        },
        form: "table",
        status: "ready",
        stepId: worked.id,
      },
    }),
  ]);

  const [website, page] = await Promise.all([
    secondWebsite(site.organization),
    companyAcademy({ organizationId, productId: site.product.id }),
  ]);

  return {
    ...site,
    academy: page,
    answerExplanation: answer,
    bankItem,
    buddyAnswer,
    chapterId: site.answer.chapter.id,
    chapterMap,
    courseId,
    document,
    drawing,
    lessonId: first.lesson.id,
    opening,
    organizationId,
    otherChapterId: chapter.id,
    otherChapterLessonId,
    otherLessonId: second.lesson.id,
    otherProblem,
    screens: { check, explanation, hook, worked },
    skillId: first.skillId,
    stepIds: steps.map((step) => step.id),
    website,
  };
}

export type CompanyWorld = Awaited<ReturnType<typeof companyWorld>>;

/** What people can see of a company's content, without ids or dates, to compare before and after. */
export async function readCompanyView({ organizationId }: Pick<CompanyWorld, "organizationId">) {
  const [shown, organization, courses, products, documents, openings, items, problems] =
    await Promise.all([
      getAcademy({ language: "en", organizationId }),
      prisma.organization.findUniqueOrThrow({
        select: {
          brandPages: {
            orderBy: { language: "asc" },
            select: { example: true, line: true, productLines: true },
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
                          skills: {
                            orderBy: { skillId: "asc" },
                            select: { skill: { select: { description: true, name: true } } },
                          },
                          steps: {
                            orderBy: { position: "asc" },
                            select: {
                              answerExplanations: { select: { explanation: true } },
                              content: true,
                              mediaAssetId: true,
                              sharedTutorAnswers: { select: { answer: true, suggestion: true } },
                              tutorFigures: { select: { content: true, form: true } },
                            },
                            where: CURRENT_STEPS,
                          },
                          title: true,
                        },
                      },
                    },
                  },
                  mindMap: { select: { imageUrl: true, structure: true } },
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
        where: { NOT: { course: { archivedAt: { not: null } } }, organizationId },
      }),
    ]);

  const onPage = shown.shelves.map(({ courses: listed, title }) => ({
    courses: listed.map((course) => [course.title, course.line, course.lessons]),
    title,
  }));

  return { courses, documents, items, onPage, openings, organization, problems, products };
}
