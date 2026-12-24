import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { HISTORY_KINDS } from "./history-kinds";

const PAGE_SIZE = 50;

const fieldsSchema = z.record(z.string(), z.json());

/** Who did what, the newest first: a person, an AI and whose, or us. */
export const readHistory = defineTeamsRead({
  input: z.strictObject({ after: uuidSchema().optional() }),
  name: "readHistory",
  needs: "runs",
  output: z.object({
    entries: z.array(
      z.object({
        /** The person or team it's about, by the name they have now. */
        about: z.string().nullable(),
        after: fieldsSchema,
        at: z.date(),
        before: fieldsSchema,
        by: z.enum(["person", "tool", "zoonk"]),
        id: uuidSchema(),
        kind: z.enum(HISTORY_KINDS),
        personName: z.string().nullable(),
        toolName: z.string().nullable(),
      }),
    ),
    next: uuidSchema().nullable(),
  }),
  reach: "people",
  run: async ({ db }, { after }) => {
    const found = await db.teamsHistory.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE + 1,
      where: { what: { in: [...HISTORY_KINDS] } },
      ...(after && { cursor: { id: after }, skip: 1 }),
    });

    const entries = found.slice(0, PAGE_SIZE);
    const ids = entries.flatMap(({ aboutId }) => (aboutId ? [aboutId] : []));

    const [people, groups] = await Promise.all([
      db.teamsPerson.findMany({ select: { id: true, name: true }, where: { id: { in: ids } } }),
      db.teamsGroup.findMany({ select: { id: true, name: true }, where: { id: { in: ids } } }),
    ]);

    const nameOf = new Map([...people, ...groups].map(({ id, name }) => [id, name]));

    return {
      entries: entries.map((entry) => ({
        about: nameOf.get(entry.aboutId ?? "") ?? null,
        after: fieldsSchema.safeParse(entry.after).data ?? {},
        at: entry.createdAt,
        before: fieldsSchema.safeParse(entry.before).data ?? {},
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
