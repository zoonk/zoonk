import "server-only";
import { type AbsenceCase, readCase } from "../absences/absence-story";
import { type SchoolsDb } from "../access/in-schools";
import { unseal } from "../access/seal";
import { type YearRules } from "../places/year-schema";
import { findCode } from "./attendance-codes";
import { type SeenDay, readSeenDays } from "./read-seen";

export type Start = {
  /** Null for whoever starts as here. */
  code: string | null;
  /** Nobody knew where they were, and somebody at school wrote it since. */
  found: { words: string | null } | null;
  /** What the family said about this day, when it says why. */
  told: { comesLater: boolean; words: string | null } | null;
};

/**
 * Someone who's still missing starts as away, whatever the family promised: "Done" without a look must never tell a
 * mother that her child is at school. Only an illness excuses by itself.
 */
function getMeaning({ own, seen }: { own: AbsenceCase | null; seen: SeenDay | undefined }) {
  if (seen?.isHere) {
    return null;
  }

  // Whoever is waited for or asked about is still to be found, whatever a mark said of why.
  const isSought = own?.state === "asked" || own?.reason === "later";

  if (own?.reason === "sick" || (seen?.isAway === "known" && !isSought)) {
    return "excused";
  }

  return seen?.isAway || own?.state === "announced" ? "unexcused" : null;
}

/** What was written of where they are, until a class has them in the room. */
function getFound(own: AbsenceCase | null): Start["found"] {
  const last =
    own?.isClosed && own.wasAlarm
      ? own.story.findLast(({ step }) => step === "found" || step === "here")
      : null;

  return last?.step === "found" ? { words: last.words ? unseal(last.words) : null } : null;
}

/**
 * How each child starts on an attendance nobody took yet, from what the day says of them up to then. A later lesson
 * says nothing about this one: that's how a child who was here and is gone is found.
 */
export async function readStarts({
  classId,
  day,
  db,
  personIds,
  rules,
  slot,
  timeZone,
}: {
  classId: string;
  day: Date;
  db: SchoolsDb;
  personIds: readonly string[];
  rules: Pick<YearRules, "attendance">;
  slot: number;
  timeZone: string;
}): Promise<(personId: string) => Start> {
  const seenDays = await readSeenDays({ before: { classId, slot }, day, db, personIds, timeZone });

  const absences = await db.query.absences.findMany({
    where: { day: { eq: day }, personId: { in: [...personIds] } },
  });

  const cases = new Map(absences.map((absence) => [absence.personId, readCase(absence)]));

  return (personId) => {
    const own = cases.get(personId) ?? null;
    const meaning = getMeaning({ own, seen: seenDays.get(personId) });
    const said = own?.reason ? own.story.findLast(({ words }) => words)?.words : null;

    return {
      code: meaning && (findCode(rules, meaning)?.key ?? null),
      found: getFound(own),
      told: own?.reason
        ? { comesLater: own.reason === "later", words: said ? unseal(said) : null }
        : null,
    };
  };
}
