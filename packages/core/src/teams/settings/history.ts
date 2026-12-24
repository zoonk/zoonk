import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { HISTORY_KINDS } from "./history-kinds";

const PAGE_SIZE = 50;

const fieldsSchema = z.record(z.string(), z.json());

const entrySchema = z.object({
  /** What it's about, by the name it has now: a person, a team, a course, a practice or a document. */
  about: z.string().nullable(),
  after: fieldsSchema,
  at: z.date(),
  before: fieldsSchema,
  by: z.enum(["person", "tool", "zoonk"]),
  id: uuidSchema(),
  kind: z.enum(HISTORY_KINDS),
  personName: z.string().nullable(),
  toolName: z.string().nullable(),
});

/** What somebody held is for undoing the press that took them out. Some of it was sent to them alone. */
function readBefore(before: unknown): z.output<typeof fieldsSchema> {
  const { held: _held, ...fields } = fieldsSchema.safeParse(before).data ?? {};
  return fields;
}

/** Who did what, the newest first: a person, an AI and whose, or us. */
export const readHistory = defineTeamsRead({
  input: z.strictObject({ after: uuidSchema().optional() }),
  name: "readHistory",
  needs: "runs",
  output: z.object({ entries: z.array(entrySchema), next: uuidSchema().nullable() }),
  reach: "people",
  run: async ({ actor: { organizationId }, db }, { after }) => {
    const found = await db.teamsHistory.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      where: {
        // Writing one that came to nothing says so where it was asked.
        NOT: { aboutId: null, what: "keepSituation" },
        what: { in: [...HISTORY_KINDS] },
      },
      ...(after && { cursor: { id: after }, skip: 1 }),
    });

    const entries = found.slice(0, PAGE_SIZE);
    const ids = entries.flatMap(({ aboutId }) => (aboutId ? [aboutId] : []));

    const about = { where: { id: { in: ids } } };

    const [people, groups, trainings, situations, documents] = await Promise.all([
      db.teamsPerson.findMany({ select: { id: true, name: true }, ...about }),
      db.teamsGroup.findMany({ select: { id: true, name: true }, ...about }),
      db.teamsTraining.findMany({ select: { id: true, title: true }, ...about }),
      db.teamsSituation.findMany({ select: { id: true, title: true }, ...about }),
      prisma.brandDocument.findMany({
        select: { id: true, title: true },
        where: { id: { in: ids }, organizationId },
      }),
    ]);

    const nameOf = new Map([
      ...[...people, ...groups].map(({ id, name }) => [id, name] as const),
      ...[...trainings, ...situations, ...documents].map(({ id, title }) => [id, title] as const),
    ]);

    return {
      entries: entries.map((entry) => ({
        about: nameOf.get(entry.aboutId ?? "") ?? null,
        after: fieldsSchema.safeParse(entry.after).data ?? {},
        at: entry.createdAt,
        before: readBefore(entry.before),
        by: entry.by,
        id: entry.id,
        kind: z.enum(HISTORY_KINDS).parse(entry.what),
        personName: entry.personName,
        toolName: entry.toolName,
      })),
      next: found.length > PAGE_SIZE ? (entries.at(-1)?.id ?? null) : null,
    };
  },
  tool: false,
});
