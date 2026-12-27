import "server-only";
import { and, db, eq, gte, lt, matching, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type OfficialSchoolLine } from "./official-school";
import { LONGEST_PART, type SendListStep, describeBrokenFile } from "./send-official-list";
import { OFFICIAL_LISTS, type OfficialListName } from "./sources";

/** A part rewrites the index of up to 2,000 names, which a busy database takes longer over than a page's query. */
const PART_TIMEOUT_MS = 30_000;

const LONGEST_TEXT = 300;
const text = z.string().trim().min(1).max(LONGEST_TEXT);

const lineSchema = z.strictObject({
  email: text.nullable(),
  isPublic: z.boolean().nullable(),
  name: text,
  number: text,
  phone: text.nullable(),
  place: z.string().regex(/^[A-Z]{2}(?:-[A-Z0-9]{1,3})?$/u),
  searchName: z.string().min(1).max(1000),
  stages: z.array(text).max(30),
  town: text.nullable(),
}) satisfies z.ZodType<OfficialSchoolLine>;

const listSchema = z.enum(["gias", "inep", "nces", "pss"]) satisfies z.ZodType<OfficialListName>;

/** One step of a list's load. `apply: false` only counts what the part would change. */
export const officialListStepSchema = z.discriminatedUnion("step", [
  z.strictObject({ list: listSchema, step: z.literal("start") }),
  z.strictObject({
    apply: z.boolean(),
    lines: z.array(lineSchema).min(1).max(LONGEST_PART),
    list: listSchema,
    startedAt: z.iso.datetime(),
    step: z.literal("keep"),
  }),
  z.strictObject({
    list: listSchema,
    startedAt: z.iso.datetime(),
    step: z.literal("finish"),
    total: z.int().positive(),
  }),
]);

export type OfficialListStep = z.infer<typeof officialListStepSchema>;

/** The file or its parts aren't whole, so what they lack can't leave the list. */
export class BrokenListError extends Error {
  override name = "BrokenListError";
}

const { officialSchools } = tables;

function startList(authority: string) {
  return db.$count(officialSchools, eq(officialSchools.authority, authority)).then((known) => ({
    known,
    // Ours and not the database's, whose own clock may be in another time zone than its columns.
    startedAt: new Date().toISOString(),
  }));
}

/** The newest load of a school wins, so one that began before never writes over it. */
function keepPart({
  apply,
  authority,
  lines,
  startedAt,
}: {
  apply: boolean;
  authority: string;
  lines: OfficialSchoolLine[];
  startedAt: string;
}) {
  const part = sql`jsonb_to_recordset(${JSON.stringify(lines)}::jsonb) AS line(
    number text, name text, "searchName" text, place text, town text, stages text[],
    "isPublic" boolean, email text, phone text)`;

  return db.transaction(
    async (tx) => {
      const { rows } = await tx.execute<{ added: number; changed: number; same: number }>(sql`
      SELECT (count(*) FILTER (WHERE school.id IS NULL))::int AS added,
        (count(*) FILTER (WHERE differs))::int AS changed,
        (count(*) FILTER (WHERE NOT differs))::int AS same
      FROM ${part}
      LEFT JOIN official_schools school
        ON school.authority = ${authority} AND school.number = line.number
      CROSS JOIN LATERAL (SELECT CASE WHEN school.id IS NOT NULL THEN
        (school.name, school.search_name, school.place, school.town, school.stages,
          school.is_public, school.email, school.phone)
        IS DISTINCT FROM (line.name, line."searchName", line.place, line.town, line.stages,
          line."isPublic", line.email, line.phone) END AS differs) compared`);

      if (apply) {
        await tx.execute(sql`
        INSERT INTO official_schools AS school
          (authority, number, name, search_name, place, town, stages, is_public, email, phone,
            created_at, updated_at)
        SELECT ${authority}, line.number, line.name, line."searchName", line.place, line.town,
          line.stages, line."isPublic", line.email, line.phone, started, started
        FROM ${part}, (SELECT ${startedAt.replace("Z", "")}::timestamp AS started) load
        ORDER BY line.number
        ON CONFLICT (authority, number) DO UPDATE SET name = excluded.name,
          search_name = excluded.search_name, place = excluded.place, town = excluded.town,
          stages = excluded.stages, is_public = excluded.is_public, email = excluded.email,
          phone = excluded.phone, updated_at = excluded.updated_at
        WHERE school.updated_at <= excluded.updated_at`);
      }

      return rows[0] ?? { added: 0, changed: 0, same: 0 };
    },
    { timeoutMs: PART_TIMEOUT_MS },
  );
}

/**
 * Drops the schools no part of this load had. What decides it is what the parts saved and never what the sender
 * says, so a load that skipped one, or a time that never was, removes nothing.
 */
async function finishList({
  authority,
  startedAt,
  total,
}: {
  authority: string;
  startedAt: string;
  total: number;
}) {
  const began = new Date(startedAt);
  const ofList = eq(officialSchools.authority, authority);

  const [known, kept] = await Promise.all([
    db.$count(officialSchools, and(ofList, lt(officialSchools.createdAt, began))),
    db.$count(officialSchools, and(ofList, gte(officialSchools.updatedAt, began))),
  ]);

  if (kept < total) {
    throw new BrokenListError(
      `Only ${kept} of this file's ${total} schools arrived. No school was removed. Run it again.`,
    );
  }

  const broken = describeBrokenFile({ known, total: kept });

  if (broken) {
    throw new BrokenListError(broken);
  }

  const { rowCount } = await db
    .delete(officialSchools)
    .where(matching.officialSchools({ authority, updatedAt: { lt: began } }));

  return { removed: rowCount ?? 0 };
}

/** What each step of a load does, for whoever already checked who's asking. */
export function takeListStep(step: OfficialListStep) {
  const { authority } = OFFICIAL_LISTS[step.list];

  switch (step.step) {
    case "start":
      return startList(authority);
    case "keep":
      return keepPart({ ...step, authority });
    case "finish":
      return finishList({ ...step, authority });
    default:
      return step satisfies never;
  }
}

/** The same steps with no request between them, for a script and the tests. */
export function keepHere({
  apply,
  list,
}: {
  apply: boolean;
  list: OfficialListName;
}): SendListStep<OfficialSchoolLine> {
  const { authority } = OFFICIAL_LISTS[list];

  return {
    finish: (said) => finishList({ ...said, authority }),
    keep: (said) => keepPart({ ...said, apply, authority }),
    start: () => startList(authority),
  };
}
