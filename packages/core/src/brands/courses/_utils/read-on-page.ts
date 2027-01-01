import "server-only";
import { asc, db, sql } from "@zoonk/db";
import { type CoverChoice, coverChoiceSchema } from "../../lessons/cover-icons";

export type CourseOnPage = {
  address: string;
  cover: CoverChoice | null;
  isHidden: boolean;
  /** Its team published it. Until then nobody finds it. */
  isLive: boolean;
  isTranslation: boolean;
  /** The page's languages it isn't in yet. */
  openLanguages: string[];
  /** What hiding and showing it name: the course in the page's main language. */
  placeId: string;
  productId: string | null;
  /** The same course in each language of the page, the main one first. */
  versions: { id: string; language: string }[];
};

/** Where the course stands on the page, which a translation takes from the one it translates. */
export async function readOnPage(courseId: string): Promise<CourseOnPage | null> {
  const row = await db.query.academyCourses.findFirst({
    where: { courseId },
    with: {
      course: { columns: { slug: true }, with: { organization: { with: { brandSite: true } } } },
    },
  });

  if (!row) {
    return null;
  }

  const placeId = row.originalId ?? row.courseId;

  const versions = await db.query.academyCourses.findMany({
    orderBy: (place) => [sql`${place.originalId} asc nulls first`, asc(place.language)],
    where: {
      OR: [{ courseId: placeId }, { originalId: placeId }],
      course: { archivedAt: { isNull: true } },
    },
  });

  const original = versions.find((version) => version.courseId === placeId);
  const offered = row.course.organization?.brandSite?.languages ?? [];

  return {
    address: `/courses/${row.course.slug}`,
    cover: coverChoiceSchema.safeParse(original?.icon).data ?? null,
    isHidden: Boolean(original?.hiddenAt),
    isLive: row.position !== null,
    isTranslation: row.originalId !== null,
    openLanguages: offered.filter((code) => !versions.some(({ language }) => language === code)),
    placeId,
    productId: original?.productId ?? null,
    versions: versions.map(({ courseId: id, language }) => ({ id, language })),
  };
}
