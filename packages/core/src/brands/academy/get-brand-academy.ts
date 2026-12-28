import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { type TeamAcademy, readTeamAcademy } from "./read-team-academy";

export type { TeamCourse } from "./read-team-academy";

export type BrandAcademy = TeamAcademy &
  TeamPage & {
    /** The courses with a change someone proposed, to them or to anything in them. */
    waiting: string[];
  };

async function findWaiting(organizationId: string): Promise<string[]> {
  const proposed = await db
    .selectDistinct({ unitId: tables.contentFixes.unitId })
    .from(tables.contentFixes)
    .where(matching.contentFixes({ organizationId, status: "proposed" }));

  const unitIds = { in: proposed.map(({ unitId }) => unitId) };

  const courses =
    proposed.length > 0
      ? await db.query.courses.findMany({
          columns: { id: true },
          where: {
            OR: [
              { id: unitIds },
              { courseChapters: { chapterId: unitIds } },
              { courseChapters: { chapter: { lessons: { lessonId: unitIds } } } },
            ],
            academyCourse: true,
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

  const opened = await openTeamPage({ asked, company });

  if (opened.status !== "ready") {
    return opened;
  }

  const { organizationId, page } = opened;

  const [academy, waiting] = await Promise.all([
    readTeamAcademy({ language: page.language, organizationId }),
    findWaiting(organizationId),
  ]);

  return { ...academy, ...page, status: "ready", waiting };
}
