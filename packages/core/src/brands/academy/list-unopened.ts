import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type ContentKind } from "../../library/_utils/made-here";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { IS_PRIVATE } from "../sites/private-site";

/** Not live yet, or put away when its page changed hands. */
const UNOPENED_COMPANY = { OR: [{ kind: "hidden" as const }, { brandSite: IS_PRIVATE }] };

/**
 * A course an academy has before anyone can open it. One we wrote about a company's product carries
 * its name too, and people keep studying it whatever the company does with its page.
 */
const UNOPENED_COURSE = {
  OR: [{ academyCourse: { isNot: null } }, { model: COMPANY_WRITER }, { productId: null }],
  isPublished: false,
  organization: UNOPENED_COMPANY,
};

type Rows = { ids: string[]; kind: ContentKind };

function findRows({ ids, kind }: Rows) {
  const id = { in: ids };
  const select = { id: true } as const;

  switch (kind) {
    case "chapter":
      return prisma.chapter.findMany({ select, where: { homeCourse: UNOPENED_COURSE, id } });
    case "course":
      return prisma.course.findMany({ select, where: { ...UNOPENED_COURSE, id } });
    case "lesson":
      return prisma.lesson.findMany({
        select,
        where: { homeChapter: { homeCourse: UNOPENED_COURSE }, id },
      });
    case "source":
      // Its website is there for anyone to read; its files aren't.
      return prisma.source.findMany({
        select,
        where: {
          brandDocuments: {
            some: { document: { organization: UNOPENED_COMPANY, origin: "upload" } },
          },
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

/** Of these rows, the ones of an academy that isn't live, which only its team reads. */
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
