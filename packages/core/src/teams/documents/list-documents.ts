import { asc, type BrandDocument, db, desc, type Filter } from "@zoonk/db";
import { BrandDocumentProblem } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readBrief } from "../trainings/brief";
import { findPartlyRead } from "../trainings/policy-document";
import { WITH_SIZE, countPages } from "./_utils/document-size";

const MAX_DOCUMENTS = 500;

const documentSchema = z.object({
  courses: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  id: uuidSchema(),
  isFile: z.boolean(),
  isReading: z.boolean(),
  isWhole: z.boolean(),
  pages: z.int().nullable(),
  problem: z.enum(BrandDocumentProblem).nullable(),
  readAt: z.iso.datetime().nullable(),
  title: z.string(),
  unreadPages: z.array(z.int()),
  url: z.string().nullable(),
});

/** One it took away stays for the courses written from it. */
export const KEPT_DOCUMENTS = { archivedAt: { isNull: true } } satisfies Filter<"brandDocuments">;

function isBeingRead(state: BrandDocument["state"]): boolean {
  return state === "owed" || state === "reading";
}

export function getDocumentTitle({
  replacementTitle,
  state,
  title,
}: Pick<BrandDocument, "replacementTitle" | "state" | "title">): string {
  return (isBeingRead(state) && replacementTitle) || title;
}

/** Nothing here answers anybody: a course reads the ones picked for it. */
export const listDocuments = defineTeamsRead({
  input: z.strictObject({}),
  name: "listDocuments",
  needs: "writes",
  output: z.array(documentSchema),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client }) => {
    const [rows, trainings] = await Promise.all([
      db.query.brandDocuments.findMany({
        ...WITH_SIZE,
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        limit: MAX_DOCUMENTS,
        where: { ...KEPT_DOCUMENTS, organizationId },
      }),
      client.query.teamsTrainings.findMany({
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: { state: { ne: "retired" } },
      }),
    ]);

    const picks = trainings.map(({ brief, id, title }) => ({
      course: { id, title },
      documentIds: new Set(readBrief(brief).documentIds),
    }));

    const partly = await findPartlyRead(db, {
      documentIds: rows.map(({ id }) => id),
      organizationId,
    });

    return rows.map((row) => {
      const isReading = isBeingRead(row.state);

      return {
        courses: picks.flatMap(({ course, documentIds }) =>
          documentIds.has(row.id) ? [course] : [],
        ),
        id: row.id,
        isFile: row.origin === "upload",
        isReading,
        isWhole: row.state === "ready" && !partly.has(row.id),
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
