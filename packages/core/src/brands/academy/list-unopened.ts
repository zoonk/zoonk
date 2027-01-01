import "server-only";
import { type Filter, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type ContentKind } from "../../library/_utils/made-here";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { IS_PRIVATE } from "../sites/private-site";

/** Not live yet, or put away when its page changed hands. */
const UNOPENED_COMPANY = {
  OR: [{ kind: "hidden" }, { brandSite: IS_PRIVATE }],
} satisfies Filter<"organizations">;

/**
 * A course an academy has before anyone can open it. One we wrote about a company's product carries
 * its name too, and people keep studying it whatever the company does with its page.
 */
const UNOPENED_COURSE = {
  OR: [{ academyCourse: true }, { model: COMPANY_WRITER }, { productId: { isNull: true } }],
  isPublished: false,
  organization: UNOPENED_COMPANY,
} satisfies Filter<"courses">;

/** One of the page its team hasn't published, whatever the company's page is. */
const UNPUBLISHED_COURSE = {
  academyCourse: {
    OR: [{ kind: { isNotNull: true } }, { originalId: { isNotNull: true } }],
    position: { isNull: true },
  },
} satisfies Filter<"courses">;

/** A lesson made in one, unless a published course everyone opens has it too. */
const UNPUBLISHED_LESSON = {
  NOT: {
    chapters: {
      chapter: {
        courses: {
          course: {
            NOT: UNPUBLISHED_COURSE,
            archivedAt: { isNull: true },
            userId: { isNull: true },
            visibility: "public",
          },
        },
      },
    },
  },
  homeChapter: { homeCourse: UNPUBLISHED_COURSE },
} satisfies Filter<"lessons">;

type Rows = { ids: string[]; kind: ContentKind };

function findRows({ ids, kind }: Rows) {
  const id = { in: ids };
  const select = { columns: { id: true } } as const;

  switch (kind) {
    case "chapter":
      return db.query.chapters.findMany({
        ...select,
        where: { homeCourse: { OR: [UNOPENED_COURSE, UNPUBLISHED_COURSE] }, id },
      });
    case "course":
      return db.query.courses.findMany({
        ...select,
        where: { OR: [UNOPENED_COURSE, UNPUBLISHED_COURSE], id },
      });
    case "lesson":
      return db.query.lessons.findMany({
        ...select,
        where: { OR: [{ homeChapter: { homeCourse: UNOPENED_COURSE } }, UNPUBLISHED_LESSON], id },
      });
    case "source":
      // Its website is there for anyone to read; its files aren't.
      return db.query.sources.findMany({
        ...select,
        where: {
          brandDocuments: { document: { organization: UNOPENED_COMPANY, origin: "upload" } },
          id,
        },
      });
    default:
      return kind satisfies never;
  }
}

/** Kept with its companies' pages, so a page that's built ahead can ask. */
async function findRemembered({
  companies,
  ...rows
}: Rows & { companies: string[] }): Promise<string[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(...companies.map((id) => siteTag(id)));

  const found = await findRows(rows);
  return found.map((row) => row.id);
}

/**
 * Of these rows, the ones only their company's team reads: an academy's that isn't live, and a course's
 * that waits to be published.
 */
export async function listUnopened({
  kind,
  rows,
}: {
  kind: ContentKind;
  rows: readonly { id: string; organizationId: string }[];
}): Promise<Set<string>> {
  if (rows.length === 0) {
    return new Set();
  }

  const ids = rows.map((row) => row.id);

  // The API never hears that a company opened or closed anything, and builds no page ahead.
  const asked =
    process.env.ZOONK_APP === "api"
      ? ids
      : await findRemembered({
          companies: [...new Set(rows.map((row) => row.organizationId))],
          ids,
          kind,
        });

  // Nobody is kept out on an old answer.
  const closed = asked.length > 0 ? await findRows({ ids: asked, kind }) : [];
  return new Set(closed.map((row) => row.id));
}
