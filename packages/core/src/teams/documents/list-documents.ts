import { type BrandDocument, prisma } from "@zoonk/db";
import { BrandDocumentProblem } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { sourceStructureSchema } from "../../library/sources/source-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readBrief } from "../trainings/brief";

const MAX_DOCUMENTS = 500;

const documentSchema = z.object({
  /** The courses that change when it does. */
  courses: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  id: uuidSchema(),
  isFile: z.boolean(),
  isReading: z.boolean(),
  /** Of a file, or how many were read of an address. Null while there are none. */
  pages: z.int().nullable(),
  /** Why it couldn't be read. */
  problem: z.enum(BrandDocumentProblem).nullable(),
  readAt: z.iso.datetime().nullable(),
  title: z.string(),
  /** The pages of a file nobody could read, by number. */
  unreadPages: z.array(z.int()),
  url: z.string().nullable(),
});

type Row = BrandDocument & {
  _count: { sources: number };
  sources: { source: { structure: unknown } }[];
};

/** What the company keeps. One it took away stays for the courses written from it. */
export const KEPT_DOCUMENTS = { archivedAt: null } as const;

/** The name it goes by: a newer file's own, while that one is being read. */
export function getDocumentTitle({
  replacementTitle,
  state,
  title,
}: Pick<BrandDocument, "replacementTitle" | "state" | "title">): string {
  return (isBeingRead(state) && replacementTitle) || title;
}

function isBeingRead(state: BrandDocument["state"]): boolean {
  return state === "owed" || state === "reading";
}

function countPages({ _count, origin, sources }: Row): number | null {
  const file = origin === "upload" ? sources[0]?.source : null;
  return sourceStructureSchema.safeParse(file?.structure).data?.pages ?? (_count.sources || null);
}

/** What the company's courses are written from. Nothing here answers anybody: a course reads the ones picked for it. */
export const listDocuments = defineTeamsRead({
  input: z.strictObject({}),
  name: "listDocuments",
  needs: "writes",
  output: z.array(documentSchema),
  reach: "company",
  run: async ({ actor: { organizationId }, db }) => {
    const [rows, trainings] = await Promise.all([
      prisma.brandDocument.findMany({
        include: {
          _count: { select: { sources: true } },
          sources: { select: { source: { select: { structure: true } } }, take: 1 },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: MAX_DOCUMENTS,
        where: { ...KEPT_DOCUMENTS, organizationId },
      }),
      db.teamsTraining.findMany({
        orderBy: [{ title: "asc" }, { id: "asc" }],
        where: { state: { not: "retired" } },
      }),
    ]);

    const picks = trainings.map(({ brief, id, title }) => ({
      course: { id, title },
      documentIds: new Set(readBrief(brief).documentIds),
    }));

    return rows.map((row) => {
      const isReading = isBeingRead(row.state);

      return {
        courses: picks.flatMap(({ course, documentIds }) =>
          documentIds.has(row.id) ? [course] : [],
        ),
        id: row.id,
        isFile: row.origin === "upload",
        isReading,
        pages: countPages(row),
        problem: row.state === "failed" ? row.problem : null,
        readAt: row.readAt?.toISOString() ?? null,
        title: getDocumentTitle(row),
        unreadPages: row.unreadPages,
        url: row.origin === "upload" ? null : row.url,
      };
    });
  },
  tool: true,
});
