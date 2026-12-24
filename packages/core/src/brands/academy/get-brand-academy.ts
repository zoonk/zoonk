import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type TeamAcademy, readTeamAcademy } from "./read-team-academy";

export type { CourseList, TeamCourse } from "./read-team-academy";

export type BrandAcademy = TeamAcademy & {
  color: string | null;
  language: string;
  /** The languages the page is written in, the main one first. */
  languages: string[];
  /** What the company offers, for a page with no course yet. */
  products: { id: string; name: string }[];
  /** The courses with a change someone proposed, to them or to anything in them. */
  waiting: string[];
};

async function findWaiting(organizationId: string): Promise<string[]> {
  const proposed = await prisma.contentFix.findMany({
    distinct: ["unitId"],
    select: { unitId: true },
    where: { organizationId, status: "proposed" },
  });

  const unitIds = { in: proposed.map(({ unitId }) => unitId) };

  const courses =
    proposed.length > 0
      ? await prisma.course.findMany({
          select: { id: true },
          where: {
            OR: [
              { id: unitIds },
              { courseChapters: { some: { chapterId: unitIds } } },
              {
                courseChapters: { some: { chapter: { lessons: { some: { lessonId: unitIds } } } } },
              },
            ],
            academyCourse: { isNot: null },
            organizationId,
          },
        })
      : [];

  return courses.map(({ id }) => id);
}

/** The courses on a company's page as customers see them, for its team to put in order. */
export async function getBrandAcademy({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  BrandRefusal | (BrandAcademy & { status: "ready" })
> {
  "use cache: private";

  const reader = await getBrandReader(company);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  cacheTag(siteTag(organizationId));

  const { brandPages, brandSite, products } = await prisma.organization.findUniqueOrThrow({
    select: {
      brandPages: { select: { language: true } },
      brandSite: { select: { color: true, languages: true } },
      products: {
        orderBy: { id: "asc" },
        select: { id: true, name: true },
        where: { archivedAt: null },
      },
    },
    where: { id: organizationId },
  });

  const offered = brandSite?.languages ?? [];
  const languages = offered.filter((code) => brandPages.some((page) => page.language === code));
  const language = languages.find((code) => code === asked) ?? languages[0] ?? "en";

  const [academy, waiting] = await Promise.all([
    readTeamAcademy({ language, organizationId }),
    findWaiting(organizationId),
  ]);

  return {
    ...academy,
    color: brandSite?.color ?? null,
    language,
    languages,
    products,
    status: "ready",
    waiting,
  };
}
