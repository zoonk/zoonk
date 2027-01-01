import { db, desc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { personLookSchema } from "../people/person-look-contract";
import { HISTORY_KINDS } from "./history-kinds";

const PAGE_SIZE = 50;

const fieldsSchema = z.record(z.string(), z.json());

const entrySchema = z.object({
  about: z.string().nullable(),
  after: fieldsSchema,
  at: z.date(),
  before: fieldsSchema,
  by: z.enum(["person", "tool", "zoonk"]),
  id: uuidSchema(),
  kind: z.enum(HISTORY_KINDS),
  /** Whoever made it, or whose AI did. Null for Zoonk. */
  look: personLookSchema.nullable(),
  personId: uuidSchema().nullable(),
  personName: z.string().nullable(),
  toolName: z.string().nullable(),
});

/** `held` is for undoing the press that took somebody out. Some of it was sent to them alone. */
function readBefore(before: unknown): z.output<typeof fieldsSchema> {
  const { held: _held, ...fields } = fieldsSchema.safeParse(before).data ?? {};
  return fields;
}

export const readHistory = defineTeamsRead({
  input: z.strictObject({ after: uuidSchema().optional() }),
  name: "readHistory",
  needs: "runs",
  output: z.object({ entries: z.array(entrySchema), next: uuidSchema().nullable() }),
  reach: "people",
  run: async ({ actor: { organizationId }, db: client }, { after }) => {
    const last = after
      ? await client.query.teamsHistories.findFirst({ where: { id: after } })
      : null;

    if (after && !last) {
      return { entries: [], next: null };
    }

    const found = await client.query.teamsHistories.findMany({
      limit: PAGE_SIZE + 1,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        NOT: { aboutId: { isNull: true }, what: "keepSituation" },
        what: { in: [...HISTORY_KINDS] },
        ...(last && {
          OR: [
            { createdAt: { lt: last.createdAt } },
            { createdAt: { eq: last.createdAt }, id: { lt: last.id } },
          ],
        }),
      },
    });

    const entries = found.slice(0, PAGE_SIZE);
    const ids = entries.flatMap(({ aboutId }) => (aboutId ? [aboutId] : []));

    const where = { id: { in: ids } };

    const [people, groups, trainings, situations, documents, lookOf] = await Promise.all([
      client.query.teamsPeople.findMany({ columns: { id: true, name: true }, where }),
      client.query.teamsGroups.findMany({ columns: { id: true, name: true }, where }),
      client.query.teamsTrainings.findMany({ columns: { id: true, title: true }, where }),
      client.query.teamsSituations.findMany({ columns: { id: true, title: true }, where }),
      db.query.brandDocuments.findMany({
        columns: { id: true, title: true },
        where: { id: { in: [...ids] }, organizationId },
      }),
      client.findLooks(entries.flatMap(({ personId }) => personId ?? [])),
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
        look: entry.personId ? lookOf(entry.personId) : null,
        personId: entry.personId,
        personName: entry.personName,
        toolName: entry.toolName,
      })),
      next: found.length > PAGE_SIZE ? (entries.at(-1)?.id ?? null) : null,
    };
  },
  tool: false,
});
