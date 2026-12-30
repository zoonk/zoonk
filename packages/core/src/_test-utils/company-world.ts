import { randomUUID } from "node:crypto";
import { type Organization, db, eq, foundRow, tables } from "@zoonk/db";
import {
  brandSiteFixture,
  companyCourseFixture,
  openingFixture,
} from "@zoonk/testing/fixtures/brands";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { answerExplanationFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { COMPANY_WRITER } from "../library/courses/whole-course";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { companyAcademy } from "./company-academy";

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

  return db
    .insert(tables.brandDocuments)
    .values({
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
    })
    .returning()
    .then(foundRow);
}

/** What our AI drew and said beside the lessons: a suggestion's answer, a chapter's map and a table. */
async function aiAnswers({ chapterId, stepId }: { chapterId: string; stepId: string }) {
  const provenance = { model: "test", promptVersion: "test", runId: "test" };

  const [buddyAnswer, chapterMap, drawing] = await Promise.all([
    db
      .insert(tables.tutorSharedAnswers)
      .values({
        ...provenance,
        answer: "An unpaid invoice is money you already earned.",
        question: "simpler",
        stepId,
        suggestion: "simpler",
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.chapterMindMaps)
      .values({ chapterId, language: "en", status: "completed", structure: CHAPTER_MAP })
      .returning()
      .then(foundRow),
    db
      .insert(tables.tutorFigures)
      .values({
        ...provenance,
        content: {
          fields: { headings: ["When", "What"], rows: [["Day 1", "Invoice sent"]] },
          template: "table",
        },
        form: "table",
        status: "ready",
        stepId,
      })
      .returning()
      .then(foundRow),
  ]);

  return { buddyAnswer, chapterMap, drawing };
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
    db
      .insert(tables.brandDocuments)
      .values({
        organizationId,
        origin: "site",
        // Read already, so it isn't one of the few the daily sweep lists.
        state: "ready",
        title: "Help center",
        url: "https://help.example",
      })
      .returning()
      .then(foundRow),
    openingFixture({
      applyUrl: "https://jobs.example/support",
      lines: { asks: ["You write to customers kindly"] },
      organizationId,
      title: "Support specialist",
    }),
    db
      .insert(tables.brandProblems)
      .values({
        answerable: false,
        identityKey: randomUUID(),
        language: site.problem.language,
        organizationId,
        summary: "Customers pay weeks late.",
        title: "Customers never pay on time",
      })
      .returning()
      .then(foundRow),
    companyCourseFixture({ lessons: 1, organizationId, title: "Late payments" }),
    itemFixture({ organizationId, skillId: first.skillId }),
    mediaAssetFixture(),
    db.query.steps.findMany({
      orderBy: { position: "asc" },
      where: { lessonId: first.lesson.id, ...CURRENT_STEPS },
    }),
    courseChapterFixture({ chapterId: chapter.id, courseId, position: 1 }),
    subscriptionFixture({ plan: "brand", referenceId: organizationId }),
    db
      .insert(tables.brandPages)
      .values({
        example: "receber dos clientes em dia",
        language: "pt",
        line: "Faturas para quem trabalha por conta própria.",
        organizationId,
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

  const elsewhere = foundRow(
    await db.query.steps.findFirst({
      where: { kind: "check", lessonId: second.lesson.id, ...CURRENT_STEPS },
    }),
  );

  const [answer] = await Promise.all([
    answerExplanationFixture({ model: COMPANY_WRITER, stepId: elsewhere.id }),
    db
      .update(tables.steps)
      .set({ mediaAssetId: asset.id })
      .where(eq(tables.steps.id, worked.id))
      .returning({ id: tables.steps.id })
      .then(foundRow),
    // Our AI's, for what someone typed.
    answerExplanationFixture({ stepId: elsewhere.id }),
  ]);

  const { buddyAnswer, chapterMap, drawing } = await aiAnswers({
    chapterId: chapter.id,
    stepId: worked.id,
  });

  const [realPicture, website, page, secondProduct, removedProduct, openingLine] =
    await Promise.all([
      mediaAssetFixture({ model: COMPANY_WRITER, organizationId }),
      secondWebsite(site.organization),
      companyAcademy({ organizationId, productId: site.product.id }),
      productFixture({ name: "Papertrail Quotes", organizationId }),
      productFixture({ archivedAt: new Date(), name: "Papertrail Stamps", organizationId }),
      db.query.openingLines.findFirst({ where: { openingId: opening.id } }).then(foundRow),
    ]);

  // The one course of the page someone started, so it has lessons.
  await courseChapterFixture({
    chapterId: extra.chapter.id,
    courseId: page.courses.other.id,
    position: 0,
  });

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
    lessonPicture: asset,
    opening,
    openingLine,
    organizationId,
    otherChapterId: chapter.id,
    otherChapterLessonId,
    otherLessonId: second.lesson.id,
    otherProblem,
    realPicture,
    removedProduct,
    screens: { check, explanation, hook, worked },
    secondProduct,
    skillId: first.skillId,
    stepIds: steps.map((step) => step.id),
    website,
  };
}

export type CompanyWorld = Awaited<ReturnType<typeof companyWorld>>;
