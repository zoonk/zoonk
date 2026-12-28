import "server-only";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { type YearRules } from "../places/year-schema";
import { findCurrentTerm } from "./term-days";

type Term = YearRules["terms"][number];
type OfClass = { classId: string; db: SchoolsDb };

/** Whether a class did anything in a term that its record holds: a mark, an attendance or a lesson. */
async function hasRecord({ classId, db, term }: OfClass & { term: Term }): Promise<boolean> {
  const inTerm = { gte: parseIsoDay(term.starts), lte: parseIsoDay(term.ends) };
  const columns = { id: true } as const;

  // One transaction has one connection, so these take turns, the likeliest first.
  return (
    (await db.query.markColumns.findFirst({ columns, where: { classId, termKey: term.key } })) !==
      undefined ||
    (await db.query.attendanceRolls.findFirst({ columns, where: { classId, day: inTerm } })) !==
      undefined ||
    (await db.query.termResults.findFirst({ columns, where: { classId, termKey: term.key } })) !==
      undefined ||
    (await db.query.classSessions.findFirst({
      columns,
      where: { classSubject: { classId }, day: inTerm, state: { ne: "planned" } },
    })) !== undefined
  );
}

async function findLastWithRecord({
  terms,
  ...of
}: OfClass & { terms: readonly Term[] }): Promise<Term | null> {
  for (const term of terms.toReversed()) {
    // oxlint-disable-next-line no-await-in-loop -- The last one nearly always has something.
    if (await hasRecord({ ...of, term })) {
      return term;
    }
  }

  return null;
}

type Asked = OfClass & { terms: readonly Term[]; today: string };

/** The last term so far with anything to print. Null for a class that did nothing yet. */
export async function findPrintedTerm({ terms, today, ...of }: Asked): Promise<Term | null> {
  return findLastWithRecord({ ...of, terms: terms.filter(({ starts }) => starts <= today) });
}

/** The term a class's grades open on: the one that's running, or outside all of them the last with a record. */
export async function findShownTerm(asked: Asked): Promise<Term | null> {
  const { terms, today } = asked;
  const running = terms.find(({ ends, starts }) => starts <= today && today <= ends);
  return running ?? (await findPrintedTerm(asked)) ?? findCurrentTerm({ terms, today });
}
