import "server-only";
import { asc, db, foundRow } from "@zoonk/db";
import {
  type MaterialPage,
  formatMaterialPages,
  selectSourcePages,
  toMaterialPages,
} from "../../library/sources/material-pages";
import { type DocumentUse } from "../documents/contract";
import { toOwnSections } from "../openings/_utils/line-rows";
import { type CourseReading, loadCompanySources } from "./_utils/company-sources";
import { readBrandUnderstanding } from "./_utils/read-understanding";
import { getAnswerChapterKey } from "./answer-chapter";
import { type AnswerTarget } from "./brand-request-contract";

const MAX_ANSWER_CHARACTERS = 20_000;

/** What everything written for anyone outside the team reads from: never `team`. */
type PublicUse = Exclude<DocumentUse, "team">;

/** A company's own people may read all it wrote. */
const TEAM_USES = ["team", "product", "culture"] as const satisfies readonly DocumentUse[];

/**
 * The parts of a company's pages most about `query` that fit, whatever words they share, since the
 * pages are often in another language than the lesson.
 */
export async function selectCompanyPages({
  maxCharacters,
  query,
  ...reading
}: CourseReading & { maxCharacters: number; query: string }): Promise<MaterialPage[]> {
  const sources = await loadCompanySources(reading);
  return selectSourcePages({ maxCharacters, minShared: 0, pages: toMaterialPages(sources), query });
}

export async function loadAnswerPages({
  courseId = null,
  forTeam = false,
  pickedOnly,
  ...input
}: Pick<CourseReading, "pickedOnly"> & {
  /** The course being written. Null before there is one. */
  courseId?: string | null;
  /** The answer is for the company's own people. */
  forTeam?: boolean;
  organizationId: string;
  productIds: readonly string[];
  query: string;
}): Promise<string> {
  const pages = await selectCompanyPages({
    ...input,
    courseId,
    maxCharacters: MAX_ANSWER_CHARACTERS,
    pickedOnly,
    uses: forTeam ? TEAM_USES : ["product"],
  });

  return pages.length > 0 ? formatMaterialPages(pages) : "";
}

const MAX_CULTURE_CHARACTERS = 20_000;
const MAX_POSTING_CHARACTERS = 12_000;

/** Answers with no problem behind them: how the company works, and a job, which is done that way. */
const COMPANY_ANSWERS = [
  { kind: "culture", uses: ["culture"] },
  { kind: "opening", uses: ["culture", "product"] },
] as const satisfies readonly { kind: AnswerTarget["kind"]; uses: readonly PublicUse[] }[];

/** What the company published about how it works, and nothing about its products. */
export async function loadCulturePages({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId: string;
}): Promise<string> {
  const sources = await loadCompanySources({
    courseId,
    organizationId,
    productIds: [],
    uses: ["culture"],
  });

  return sources
    .map((source) => `# ${source.title}\n${source.text}`)
    .join("\n\n")
    .slice(0, MAX_CULTURE_CHARACTERS);
}

/** What a job's writer reads: the posting's own text and everything the company makes. */
export async function loadOpeningMaterial({
  courseId,
  openingId,
}: {
  courseId: string;
  openingId: string;
}) {
  const opening = foundRow(
    await db.query.brandOpenings.findFirst({
      where: { id: openingId },
      with: {
        lines: { orderBy: (row) => [asc(row.section), asc(row.position)], with: { words: true } },
        organization: true,
        source: { columns: { extractedText: true } },
      },
    }),
  );

  const { organizationId, title } = opening;

  const products = await db.query.products.findMany({
    orderBy: { createdAt: "asc" },
    where: { archivedAt: { isNull: true }, organizationId },
  });

  const said = Object.values(toOwnSections(opening)).flat().join("\n");

  // What the company changed on the page, or typed there, says more than a posting it differs from.
  const posting = (
    (opening.editedAt && said) ||
    (opening.source?.extractedText ?? (said || title))
  ).slice(0, MAX_POSTING_CHARACTERS);

  return {
    applicantsKnow: opening.applicantsKnow,
    company: opening.organization.name,
    pages: await loadAnswerPages({
      courseId,
      organizationId,
      productIds: products.map((product) => product.id),
      query: `${title} ${posting}`,
    }),
    posting,
    products: products.map(({ description, name }) => ({ line: description, name })),
    title,
  };
}

/** What the company a course answers for lets it read; null for any other course. */
export async function findAnsweringCompany(courseId: string): Promise<CourseReading | null> {
  const listed = await db.query.academyCourses.findFirst({
    columns: { productId: true },
    where: { courseId },
    with: {
      course: { columns: { organizationId: true } },
      original: { columns: { productId: true } },
    },
  });

  // Before the problems it solves, whose products may be others.
  if (listed?.course.organizationId) {
    const productId = listed.original?.productId ?? listed.productId;

    return {
      courseId,
      organizationId: listed.course.organizationId,
      productIds: productId ? [productId] : [],
      uses: ["product"],
    };
  }

  const problem = await db.query.brandProblems.findFirst({
    columns: { organizationId: true },
    where: { courseId },
    with: { products: { columns: { productId: true }, orderBy: { position: "asc" } } },
  });

  if (problem) {
    return {
      courseId,
      organizationId: problem.organizationId,
      productIds: problem.products.map((product) => product.productId),
      uses: ["product"],
    };
  }

  const teamCourse = await db.query.courses.findFirst({
    where: {
      id: courseId,
      organizationId: { isNotNull: true },
      userId: { isNull: true },
      visibility: "private",
    },
    with: { organization: { columns: { kind: true } } },
  });

  if (teamCourse?.organizationId) {
    return {
      courseId,
      organizationId: teamCourse.organizationId,
      pickedOnly: teamCourse.organization?.kind === "teams",
      productIds: [],
      uses: TEAM_USES,
    };
  }

  // Only a course the company owns, written as one of its own answers, reads its pages.
  const answer = await db.query.chapters.findFirst({
    columns: { identityKey: true },
    where: {
      OR: COMPANY_ANSWERS.map(({ kind }) => ({
        identityKey: { like: `${getAnswerChapterKey({ id: "", kind, language: "" })}%` },
      })),
      homeCourseId: courseId,
      organizationId: { isNotNull: true },
    },
    with: { homeCourse: { columns: { organizationId: true } } },
  });

  const written = COMPANY_ANSWERS.find(({ kind }) =>
    answer?.identityKey.startsWith(getAnswerChapterKey({ id: "", kind, language: "" })),
  );

  if (written && answer?.homeCourse?.organizationId) {
    return {
      courseId,
      organizationId: answer.homeCourse.organizationId,
      productIds: [],
      uses: written.uses,
    };
  }

  // A plan that's one person's alone has no problem; its goal still names the company.
  const goal = await db.query.goals.findFirst({
    columns: { organizationId: true },
    where: {
      organizationId: { isNotNull: true },
      primaryCourse: { visibility: "private" },
      primaryCourseId: courseId,
    },
    with: { onboardingDraft: { columns: { understanding: true } } },
  });

  const understood = readBrandUnderstanding(goal?.onboardingDraft?.understanding);
  const products = understood?.status === "helps" ? understood.products : [];

  return goal?.organizationId
    ? {
        courseId,
        organizationId: goal.organizationId,
        productIds: products.map((product) => product.productId),
        uses: ["product"],
      }
    : null;
}
