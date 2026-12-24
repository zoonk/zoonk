import "server-only";
import { prisma } from "@zoonk/db";
import { sourceKey } from "../pages/generation";
import { type AcademyPlan } from "./academy-plan";

/**
 * What a course was written from, for its company's dashboard: what its customers asked, whose words
 * no page shows, or the document or website it first quotes, by the name the company knows it by.
 */
export type CourseSource = { kind: "document" | "website"; name: string } | { kind: "question" };

type Written = {
  askedId: string | null;
  plan: AcademyPlan;
  product: { websiteDocument: { title: string } | null };
};

function findFirstQuote({ plan }: Written): string | null {
  return plan.find(({ does }) => does !== null)?.does?.sourceId ?? null;
}

/** Names the pages and files quoted. The first website's text is its own until it's read whole. */
async function nameSources({
  organizationId,
  sourceIds,
}: {
  organizationId: string;
  sourceIds: readonly string[];
}): Promise<Map<string, CourseSource>> {
  if (sourceIds.length === 0) {
    return new Map();
  }

  const documents = await prisma.brandDocument.findMany({
    include: { sources: { where: { sourceId: { in: [...sourceIds] } } } },
    where: {
      OR: [{ isMain: true }, { sources: { some: { sourceId: { in: [...sourceIds] } } } }],
      organizationId,
    },
  });

  const main = documents.find((document) => document.isMain);

  const first = main
    ? await prisma.source.findFirst({
        select: { id: true },
        where: { id: { in: [...sourceIds] }, identityKey: sourceKey(organizationId) },
      })
    : null;

  const quoted = documents.flatMap(({ origin, sources, title }) =>
    sources.map(
      ({ sourceId }) =>
        [sourceId, { kind: origin === "site" ? "website" : "document", name: title }] as const,
    ),
  );

  return new Map<string, CourseSource>([
    ...(main && first ? [[first.id, { kind: "website", name: main.title }] as const] : []),
    ...quoted,
  ]);
}

/** Null for a course whose source nobody can name: never a guess. In the courses' order. */
export async function listCourseSources({
  courses,
  organizationId,
}: {
  courses: readonly Written[];
  organizationId: string;
}): Promise<(CourseSource | null)[]> {
  const names = await nameSources({
    organizationId,
    sourceIds: [...new Set(courses.flatMap((course) => findFirstQuote(course) ?? []))],
  });

  return courses.map((course) => {
    if (course.askedId) {
      return { kind: "question" };
    }

    const quote = findFirstQuote(course);
    const website = course.product.websiteDocument;

    if (quote) {
      return names.get(quote) ?? null;
    }

    return website ? { kind: "website", name: website.title } : null;
  });
}
