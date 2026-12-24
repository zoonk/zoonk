import { randomUUID } from "node:crypto";
import { found, not, prisma, related } from "@zoonk/db";
import { brandSiteFixture, companyCourseFixture } from "@zoonk/testing/fixtures/brands";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { answerExplanationFixture, mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { COMPANY_WRITER } from "../library/courses/whole-course";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";

export function subscribe(organizationId: string) {
  return prisma.orm.public.Subscription.create({
    plan: "brand",
    referenceId: organizationId,
    status: "active",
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
    prisma.orm.public.BrandDocument.create({
      organizationId,
      origin: "site",
      // Read already, so it isn't one of the few the daily sweep lists.
      state: "ready",
      title: "Help center",
      url: "https://help.example",
    }),
    prisma.orm.public.BrandOpening.create({
      applyUrl: "https://jobs.example/support",
      organizationId,
      slug: `support-${randomUUID()}`,
      title: "Support specialist",
    }),
    prisma.orm.public.BrandProblem.create({
      answerable: false,
      identityKey: randomUUID(),
      language: site.problem.language,
      organizationId,
      summary: "Customers pay weeks late.",
      title: "Customers never pay on time",
    }),
    companyCourseFixture({ lessons: 1, organizationId, title: "Late payments" }),
    itemFixture({ organizationId, skillId: first.skillId }),
    mediaAssetFixture(),
    prisma.orm.public.Step.where({ lessonId: first.lesson.id, ...CURRENT_STEPS })
      .orderBy((row) => row.position.asc())
      .all(),
    courseChapterFixture({ chapterId: chapter.id, courseId, position: 1 }),
    subscribe(organizationId),
    prisma.orm.public.BrandPage.create({
      example: "receber dos clientes em dia",
      language: "pt",
      organizationId,
      question: "O que atrasa suas faturas?",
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

  const elsewhere = await prisma.orm.public.Step.where({
    kind: "check",
    lessonId: second.lesson.id,
    ...CURRENT_STEPS,
  }).firstOrThrow();

  const [answer] = await Promise.all([
    answerExplanationFixture({ model: COMPANY_WRITER, stepId: elsewhere.id }),
    found(prisma.orm.public.Step.where({ id: worked.id }).updateAll({ mediaAssetId: asset.id })),
    // Our AI's, for what someone typed.
    answerExplanationFixture({ stepId: elsewhere.id }),
  ]);

  const provenance = { model: "test", promptVersion: "test", runId: "test" };

  const [buddyAnswer, chapterMap, drawing] = await Promise.all([
    prisma.orm.public.TutorSharedAnswer.create({
      ...provenance,
      answer: "An unpaid invoice is money you already earned.",
      question: "simpler",
      stepId: worked.id,
      suggestion: "simpler",
    }),
    prisma.orm.public.ChapterMindMap.create({
      chapterId: chapter.id,
      language: "en",
      status: "completed",
      structure: CHAPTER_MAP,
    }),
    prisma.orm.public.TutorFigure.create({
      ...provenance,
      content: {
        fields: { headings: ["When", "What"], rows: [["Day 1", "Invoice sent"]] },
        template: "table",
      },
      form: "table",
      status: "ready",
      stepId: worked.id,
    }),
  ]);

  return {
    ...site,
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
  };
}

export type CompanyWorld = Awaited<ReturnType<typeof companyWorld>>;

/** What people can see of a company's content, without ids or dates, to compare before and after. */
export async function readCompanyView({ organizationId }: Pick<CompanyWorld, "organizationId">) {
  const { orm } = prisma;

  const [organization, courses, products, documents, openings, items, problems] = await Promise.all(
    [
      orm.public.Organization.where({ id: organizationId })
        .select("name")
        .include("brandPages", (pages) =>
          pages
            .orderBy((page) => page.language.asc())
            .select("example", "productLines", "question"),
        )
        .include("brandSite", (site) => site.select("color", "languages"))
        .firstOrThrow(),
      orm.public.Course.where({ archivedAt: null, isPublished: true, organizationId })
        .orderBy((course) => course.title.asc())
        .select("title")
        .include("courseChapters", (chapters) =>
          chapters
            .orderBy((placed) => placed.position.asc())
            .select("position")
            .include("chapter", (chapter) =>
              chapter
                .select("title")
                .include("mindMap", (map) => map.select("imageUrl", "structure"))
                .include("lessons", (lessons) =>
                  lessons
                    .orderBy((placed) => placed.position.asc())
                    .select("position")
                    .include("lesson", (lesson) =>
                      lesson
                        .select("title")
                        .include("skills", (skills) =>
                          skills
                            .orderBy((taught) => taught.skillId.asc())
                            .select("skillId")
                            .include("skill", (skill) => skill.select("description", "name")),
                        )
                        .include("steps", (steps) =>
                          steps
                            .where(CURRENT_STEPS)
                            .orderBy((step) => step.position.asc())
                            .select("content", "mediaAssetId")
                            .include("answerExplanations", (answers) =>
                              answers.select("explanation"),
                            )
                            .include("sharedTutorAnswers", (answers) =>
                              answers.select("answer", "suggestion"),
                            )
                            .include("tutorFigures", (figures) =>
                              figures.select("content", "form"),
                            ),
                        ),
                    ),
                ),
            ),
        )
        .all(),
      orm.public.Product.where({ archivedAt: null, organizationId })
        .orderBy((product) => product.name.asc())
        .select("description", "name")
        .all(),
      orm.public.BrandDocument.where({ archivedAt: null, organizationId })
        .orderBy((document) => document.title.asc())
        .select("title")
        .all(),
      orm.public.BrandOpening.where({ organizationId, status: "open" })
        .orderBy((opening) => opening.title.asc())
        .select("title")
        .all(),
      orm.public.Item.where({ organizationId, retiredAt: null })
        .orderBy((item) => item.id.asc())
        .select("content")
        .all(),
      orm.public.BrandProblem.where({ organizationId })
        .where((problem) => not(problem.course.some((course) => course.archivedAt.isNotNull())))
        .orderBy((problem) => problem.title.asc())
        .select("title")
        .include("mergedInto", (merged) => merged.select("title"))
        .all(),
    ],
  );

  return {
    // Prisma reads a relation only beside a column of its parent, so what places each row goes here.
    courses: courses.map(({ courseChapters, ...course }) => ({
      ...course,
      chapters: courseChapters.map(({ chapter }) => {
        const { lessons, ...shown } = related(chapter);

        return {
          ...shown,
          lessons: lessons.map(({ lesson }) => {
            const { skills, ...taught } = related(lesson);
            return { ...taught, skills: skills.map(({ skill }) => skill) };
          }),
        };
      }),
    })),
    documents,
    items,
    openings,
    organization,
    problems,
    products,
  };
}
