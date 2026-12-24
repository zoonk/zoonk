import "server-only";
import { prisma } from "@zoonk/db";
import { type ContentKind } from "../../library/_utils/made-here";
import { IS_PRIVATE } from "../sites/private-site";

/** Not live yet, or put away when its page changed hands. */
const UNOPENED_COMPANY = { OR: [{ kind: "hidden" as const }, { brandSite: IS_PRIVATE }] };

/**
 * A course an academy has before anyone can open it. One we wrote about a company's product carries
 * its name too, and people keep studying it whatever the company does with its page.
 */
const UNOPENED_COURSE = { isPublished: false, organization: UNOPENED_COMPANY, productId: null };

function findRows({ ids, kind }: { ids: string[]; kind: ContentKind }) {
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

/**
 * Of these rows, the ones of an academy that isn't live, which only its team reads. Read fresh,
 * since going live has to open them to everyone at once.
 */
export async function listUnopened({
  ids,
  kind,
}: {
  ids: string[];
  kind: ContentKind;
}): Promise<Set<string>> {
  const rows = ids.length > 0 ? await findRows({ ids, kind }) : [];
  return new Set(rows.map((row) => row.id));
}
