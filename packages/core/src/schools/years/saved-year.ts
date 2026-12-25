import "server-only";
import { type SchoolYear, type SchoolYearState, eq, foundRow, sql, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type YearRules, yearRulesSchema } from "../places/year-schema";

export type SavedYear = { id: string; name: string; rules: YearRules; state: SchoolYearState };

const SAVED = { columns: { id: true, name: true, rules: true, state: true } } as const;

function toSavedYear(row: Pick<SchoolYear, keyof typeof SAVED.columns>): SavedYear {
  return { ...row, rules: yearRulesSchema.parse(row.rules) };
}

export async function readYear(db: SchoolsDb, id: string): Promise<SavedYear> {
  return toSavedYear(foundRow(await db.query.schoolYears.findFirst({ ...SAVED, where: { id } })));
}

async function findYear(db: SchoolsDb, id: string): Promise<SavedYear> {
  const row = await db.query.schoolYears.findFirst({ ...SAVED, where: { id } });
  return row ? toSavedYear(row) : refuse("notFound");
}

/** Held until the change is saved, so two people changing its rules at once don't lose either's. */
export async function holdYear(db: SchoolsDb, id: string): Promise<SavedYear> {
  await db.execute(sql`SELECT id FROM school_years WHERE id = ${id}::uuid FOR UPDATE`);
  return findYear(db, id);
}

/** Holds several years at once, always in the same order, and says how each one is by then. */
export async function holdYears(
  db: SchoolsDb,
  ids: readonly string[],
): Promise<Map<string, SchoolYearState>> {
  const rows = (
    await db.execute<{ id: string; state: SchoolYearState }>(sql`
    SELECT id, state FROM school_years WHERE id = ANY (${sql.param(ids)}::uuid[]) ORDER BY id FOR UPDATE`)
  ).rows;

  return new Map(rows.map(({ id, state }) => [id, state]));
}

/** A closed year reads fine and never changes. */
export async function holdUnclosedYear(db: SchoolsDb, id: string): Promise<SavedYear> {
  const year = await holdYear(db, id);
  return year.state === "closed" ? refuse("yearClosed") : year;
}

/** Saves a year's rules once they still hold together, or says which part doesn't. */
export async function saveYearRules(
  db: SchoolsDb,
  { id, rules }: { id: string; rules: YearRules },
): Promise<YearRules> {
  const parsed = yearRulesSchema.safeParse(rules);

  if (!parsed.success) {
    return refuse(parsed.error.issues.some(({ path }) => path[0] === "terms") ? "dates" : "rules");
  }

  foundRow(
    await db
      .update(tables.schoolYears)
      .set({
        endsOn: new Date(parsed.data.ends),
        rules: parsed.data,
        startsOn: new Date(parsed.data.starts),
      })
      .where(eq(tables.schoolYears.id, id))
      .returning({ id: tables.schoolYears.id }),
  );

  return parsed.data;
}

const CENTURY_DIGITS = 2;

/** "2027", or "2026–27" for one that ends in the next. */
export function nameYear({ ends, starts }: { ends: string; starts: string }): string {
  const [first = "", last = ""] = [starts, ends].map((date) => date.split("-", 1)[0]);
  return first === last ? first : `${first}–${last.slice(CENTURY_DIGITS)}`;
}
