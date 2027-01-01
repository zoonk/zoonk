import "server-only";
import { asc, db, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type MaterialPage,
  formatMaterialPages,
  selectSourcePages,
  toMaterialPages,
} from "../../library/sources/material-pages";
import { type DocumentUse } from "../documents/contract";
import { toOwnSections } from "../openings/_utils/line-rows";
import { type CourseReading, loadCompanySources } from "./_utils/company-sources";
import { type CourseTarget } from "./course-target";
import { getWrittenChapterKey } from "./written-chapter";

const MAX_PAGES_CHARACTERS = 20_000;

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

type AboutCourse = Omit<CourseReading, "uses"> & { query: string };

async function loadPages(reading: AboutCourse & Pick<CourseReading, "uses">): Promise<string> {
  const pages = await selectCompanyPages({ ...reading, maxCharacters: MAX_PAGES_CHARACTERS });
  return pages.length > 0 ? formatMaterialPages(pages) : "";
}

/** What a team's writer reads: all the company wrote, its private documents included. */
export function loadTeamPages(input: Omit<AboutCourse, "productIds">): Promise<string> {
  return loadPages({ ...input, productIds: [], uses: TEAM_USES });
}

const MAX_CULTURE_CHARACTERS = 20_000;
const MAX_POSTING_CHARACTERS = 12_000;

const WRITTEN_USES = [
  { kind: "culture", uses: ["culture"] },
  { kind: "opening", uses: ["culture", "product"] },
] as const satisfies readonly { kind: CourseTarget["kind"]; uses: readonly PublicUse[] }[];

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
    pages: await loadPages({
      courseId,
      organizationId,
      productIds: products.map((product) => product.id),
      query: `${title} ${posting}`,
      uses: ["product"],
    }),
    posting,
    products: products.map(({ description, name }) => ({ line: description, name })),
    title,
  };
}

/**
 * What someone asked on a company's page before its lessons played without a plan. Only the plans that
 * came from it read it, and only for the products that help.
 */
const helpingProductsSchema = z.object({
  products: z.array(z.object({ productId: uuidSchema() })),
  status: z.literal("helps"),
});

/** What a company lets one of its courses read; null for any other course. */
export async function findCourseReading(courseId: string): Promise<CourseReading | null> {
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

  // Only a course the company owns, written for its jobs, reads its pages.
  const chapter = await db.query.chapters.findFirst({
    columns: { identityKey: true },
    where: {
      OR: WRITTEN_USES.map(({ kind }) => ({
        identityKey: { like: `${getWrittenChapterKey({ id: "", kind })}%` },
      })),
      homeCourseId: courseId,
      organizationId: { isNotNull: true },
    },
    with: { homeCourse: { columns: { organizationId: true } } },
  });

  const written = WRITTEN_USES.find(({ kind }) =>
    chapter?.identityKey.startsWith(getWrittenChapterKey({ id: "", kind })),
  );

  if (written && chapter?.homeCourse?.organizationId) {
    return {
      courseId,
      organizationId: chapter.homeCourse.organizationId,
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

  const helping = helpingProductsSchema.safeParse(goal?.onboardingDraft?.understanding).data;

  return goal?.organizationId
    ? {
        courseId,
        organizationId: goal.organizationId,
        productIds: helping?.products.map((product) => product.productId) ?? [],
        uses: ["product"],
      }
    : null;
}
