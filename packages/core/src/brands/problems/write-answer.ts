import "server-only";
import {
  type AnswerBrandProblemParams,
  answerBrandProblem,
} from "@zoonk/ai/tasks/brands/answer-brand-problem";
import { type BrandAnswer } from "@zoonk/ai/tasks/brands/brand-answer-rules";
import { writeAcademyLessons } from "@zoonk/ai/tasks/brands/write-academy-lessons";
import { writeBrandCulture } from "@zoonk/ai/tasks/brands/write-brand-culture";
import { writeOpeningPath } from "@zoonk/ai/tasks/brands/write-opening-path";
import { writeTeamPath } from "@zoonk/ai/tasks/brands/write-team-path";
import { db, foundRow } from "@zoonk/db";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { type CurriculumScope, getScopeModel } from "../../library/curriculum/curriculum-scope";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { readHouseWords } from "../../teams/company/house-words";
import { listCourseRules } from "../../teams/trainings/training-need";
import { academyPlanSchema } from "../academy/academy-plan";
import { type Asked, readAsked } from "./_utils/asked";
import { readAnswerCourse } from "./answer-course";
import { type AnswerTarget } from "./brand-request-contract";
import {
  findAnsweringCompany,
  loadAnswerPages,
  loadCulturePages,
  loadOpeningMaterial,
} from "./company-pages";
import { loadCustomersKnow } from "./readers-know";

/**
 * The lessons on how the company works that a job's own come after, once they're named. A lesson or a
 * whole course the company took out is never placed again.
 */
async function listCultureLessons({ asked }: { asked: Asked }) {
  const { language, organizationId } = asked;
  const culture = await readAnswerCourse({ id: organizationId, kind: "culture", language });

  return culture?.status === "completed"
    ? db.query.chapterLessons.findMany({
        columns: { lessonId: true },
        orderBy: { position: "asc" },
        where: {
          chapter: { homeCourse: { archivedAt: { isNull: true } } },
          chapterId: culture.chapterId,
        },
        with: { lesson: { columns: { title: true } } },
      })
    : [];
}

/** What's placed before the lessons written for this target, never copied. Nothing for any but a job. */
export async function listPlacedLessons(target: AnswerTarget): Promise<string[]> {
  const asked = target.kind === "opening" ? await readAsked(target) : null;
  const lessons = asked ? await listCultureLessons({ asked }) : [];
  return lessons.map((lesson) => lesson.lessonId);
}

/** The course on how the company works, which a job's course waits for. */
export async function findCultureTarget(target: AnswerTarget): Promise<AnswerTarget | null> {
  const asked = target.kind === "opening" ? await readAsked(target) : null;

  if (!asked) {
    return null;
  }

  const culture = { id: asked.organizationId, kind: "culture", language: asked.language } as const;
  return (await readAsked(culture)) ? culture : null;
}

/**
 * Everything the answer's writer reads: the need in general words and what the company publishes,
 * never the words, name, file or numbers of whoever brought it.
 */
async function loadAnswerPrompt({
  asked,
  courseId,
}: {
  asked: Asked;
  courseId: string;
}): Promise<
  Pick<
    AnswerBrandProblemParams,
    "company" | "customersKnow" | "language" | "pages" | "problem" | "products"
  >
> {
  const productIds = asked.products.map((product) => product.productId);
  const reading = asked.teamId ? await findAnsweringCompany(courseId) : null;

  const [organization, customersKnow, products] = await Promise.all([
    db.query.organizations
      .findFirst({ columns: { name: true }, where: { id: asked.organizationId } })
      .then(foundRow),
    loadCustomersKnow(productIds),
    db.query.products.findMany({
      columns: { id: true, name: true },
      where: { archivedAt: { isNull: true }, id: { in: [...productIds] } },
    }),
  ]);

  const names = new Map(products.map(({ id, name }) => [id, name]));

  const helping = asked.products.flatMap(({ line, productId }) => {
    const name = names.get(productId);
    return name ? [{ line, name }] : [];
  });

  return {
    company: organization.name,
    customersKnow,
    language: asked.language,
    pages: await loadAnswerPages({
      courseId,
      forTeam: asked.teamId !== null,
      organizationId: asked.organizationId,
      pickedOnly: reading?.pickedOnly,
      productIds,
      query: [
        asked.need.title,
        asked.need.summary,
        ...helping.map(({ line, name }) => `${name} ${line}`),
      ].join(" "),
    }),
    problem: asked.need,
    products: helping,
  };
}

type AnswerScope = Pick<CurriculumScope, "ownerId" | "teamId">;

export type WrittenAnswer = {
  answer: BrandAnswer;
  provenance: LibraryProvenance;
  /** The rules a team's course is held to, each with its lesson's place in `answer`. */
  rules: { id: string; lesson: number }[];
};

async function writeForTeam({
  asked,
  courseId,
  options,
  prompt,
}: {
  asked: Asked;
  courseId: string;
  options: Pick<AnswerBrandProblemParams, "analytics" | "language" | "model">;
  prompt: Awaited<ReturnType<typeof loadAnswerPrompt>>;
}) {
  const [rules, houseWords, company] = await Promise.all([
    listCourseRules(asked, courseId),
    readHouseWords(asked.organizationId),
    db.query.organizations.findFirst({
      columns: { kind: true },
      where: { id: asked.organizationId },
    }),
  ]);

  const written = await writeTeamPath({
    ...options,
    company: prompt.company,
    drawn: company?.kind === "teams",
    houseWords,
    need: prompt.problem,
    pages: prompt.pages,
    rules: rules.map(({ words }) => words),
  });

  return {
    ...written,
    rules: rules.flatMap(({ id }, index) => {
      const lesson = written.taughtIn[index] ?? null;
      return lesson === null ? [] : [{ id, lesson }];
    }),
  };
}

/** Each kind has its own writer, and each reads only what the company published. */
async function writeFor({
  asked,
  courseId,
  options,
  target,
}: {
  asked: Asked;
  courseId: string;
  options: Pick<AnswerBrandProblemParams, "analytics" | "language" | "model">;
  target: AnswerTarget;
}) {
  if (target.kind === "culture") {
    const pages = await loadCulturePages({ courseId, organizationId: asked.organizationId });
    const written = await writeBrandCulture({ ...options, company: asked.need.title, pages });
    return { ...written, rules: [] };
  }

  if (target.kind === "opening") {
    const [material, culture] = await Promise.all([
      loadOpeningMaterial({ courseId, openingId: target.id }),
      listCultureLessons({ asked }),
    ]);

    const written = await writeOpeningPath({
      ...options,
      ...material,
      cultureLessons: culture.map(({ lesson }) => lesson.title),
    });

    return { ...written, rules: [] };
  }

  const prompt = await loadAnswerPrompt({ asked, courseId });

  if (target.kind === "academy") {
    const { line, plan } = foundRow(
      await db.query.academyCourses.findFirst({ where: { courseId: target.id } }),
    );

    const written = await writeAcademyLessons({
      ...options,
      company: prompt.company,
      customersKnow: prompt.customersKnow,
      lessons: academyPlanSchema.parse(plan),
      line,
      pages: prompt.pages,
      product: prompt.products[0] ?? null,
      title: prompt.problem.title,
    });

    return { ...written, rules: [] };
  }

  return target.kind === "team"
    ? writeForTeam({ asked, courseId, options, prompt })
    : { ...(await answerBrandProblem({ ...prompt, ...options })), rules: [] };
}

export async function writeAnswer({
  analytics,
  courseId,
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  courseId: string;
  target: AnswerTarget;
  workflowRunId: string;
}): Promise<WrittenAnswer | null> {
  const asked = await readAsked(target);

  if (!asked) {
    return null;
  }

  const scope: AnswerScope = { ownerId: asked.ownerId, teamId: asked.teamId };

  const options = {
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    language: asked.language,
    model: getScopeModel(scope),
  };

  const written = await writeFor({ asked, courseId, options, target });
  return { answer: written.data, provenance: written.provenance, rules: written.rules };
}
