import "server-only";
import { sql } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { readOwners } from "../people/person-ids";
import { type YearRules } from "../places/year-schema";
import { listUncountedTries } from "../tests/list-uncounted-tries";
import { toSchoolDay } from "../work/given-rows";
import { COLUMN_KINDS } from "./cell";
import { type MarkBook } from "./read-mark-book";
import { getTermSpan } from "./term-days";

const SKILL_STATES = ["sortedOut", "strong", "working"] as const;
const MOST_SORTED_OUT = 2;
const FEWEST_RIGHT = 2;

/** One thing the term's record says of a student. A comment is written from these and nothing else. */
export const reportFactSchema = z.discriminatedUnion("is", [
  z.object({
    assignmentId: z.string().nullable(),
    from: z.object({ outOf: z.number(), points: z.number() }).nullable(),
    id: z.string(),
    is: z.literal("mark"),
    kind: z.enum(COLUMN_KINDS),
    title: z.string(),
    value: z.union([z.number(), z.string()]),
  }),
  z.object({
    how: z.enum(SKILL_STATES),
    id: z.string(),
    is: z.literal("skill"),
    /** When they got it right after getting it wrong. */
    on: z.iso.date().nullable(),
    skillId: z.string(),
  }),
]);

export type ReportFact = z.output<typeof reportFactSchema>;

type Answer = { answeredAt: Date; isRight: boolean; personId: string; skillId: string };

type SkillFact = Extract<ReportFact, { is: "skill" }>;

/** What a term's answers say of one skill. One lucky answer says nothing either way. */
function toSkillFact(answers: readonly Answer[], timeZone: string): SkillFact | null {
  const [first] = answers;
  const lastWrong = answers.findLastIndex(({ isRight }) => !isRight);
  const rightSince = answers.slice(lastWrong + 1);
  const [since] = rightSince;

  if (!first) {
    return null;
  }

  const base = { id: first.skillId, is: "skill" as const, skillId: first.skillId };

  if (!since) {
    return { ...base, how: "working", on: null };
  }

  if (rightSince.length < FEWEST_RIGHT) {
    return null;
  }

  return lastWrong === -1
    ? { ...base, how: "strong", on: null }
    : { ...base, how: "sortedOut", on: toSchoolDay(since.answeredAt, timeZone) };
}

function pickSkills(facts: readonly SkillFact[]): SkillFact[] {
  const of = (how: SkillFact["how"]) => facts.filter((fact) => fact.how === how);
  const sortedOut = of("sortedOut").toSorted((a, b) => (b.on ?? "").localeCompare(a.on ?? ""));

  return [
    ...sortedOut.slice(0, MOST_SORTED_OUT),
    ...of("strong").slice(0, 1),
    ...of("working").slice(0, 1),
  ];
}

/** What each student got right and wrong this term, by skill. */
async function readSkillFacts({
  classSubjectId,
  db,
  now,
  personIds,
  term,
  timeZone,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
  term: YearRules["terms"][number];
  timeZone: string;
}): Promise<Map<string, SkillFact[]>> {
  const { ids, toOwner } = await readOwners(db, personIds);
  const { after, from } = getTermSpan({ term, timeZone });

  const uncounted = await listUncountedTries({
    db,
    now,
    // What it's for goes home.
    school: { timeZone },
    teaches: false,
    until: after,
    where: { classSubjectId },
  });

  const answers = (
    await db.execute<Answer>(sql`
    SELECT answer.person_id AS "personId", answer.skill_id AS "skillId",
      answer.answered_at AS "answeredAt", answer.verdict = 'right' AS "isRight"
    FROM work_answers answer JOIN assignments given ON given.id = answer.assignment_id
    WHERE given.class_subject_id = ${classSubjectId}::uuid AND answer.person_id = ANY(${sql.param(ids)}::uuid[])
      AND answer.skill_id IS NOT NULL AND answer.verdict IN ('right', 'wrong')
      AND answer.work_id <> ALL(${sql.param(uncounted)}::uuid[])
      AND answer.answered_at >= ${from}::timestamp
      AND answer.answered_at < ${after}::timestamp
    ORDER BY answer.answered_at, answer.id`)
  ).rows.map((row) => toOwner(row));

  const bySkill = Map.groupBy(answers, ({ personId, skillId }) => `${personId}:${skillId}`);

  const facts = [...bySkill.values()].flatMap((own) => {
    const fact = toSkillFact(own, timeZone);
    return fact && own[0] ? [{ fact, personId: own[0].personId }] : [];
  });

  return new Map(
    [...Map.groupBy(facts, ({ personId }) => personId)].map(([personId, own]) => [
      personId,
      pickSkills(own.map(({ fact }) => fact)),
    ]),
  );
}

/**
 * Whether anything here says what it was about. "Quiz: 77" and a count of homework fit any child, so nobody
 * writes a comment from them alone.
 */
export function saysWhatAbout(facts: readonly ReportFact[]): boolean {
  return facts.some(
    (fact) => fact.is === "skill" || fact.kind === "test" || fact.kind === "handIn",
  );
}

/** Each student's own facts of one subject's term, by person. */
export async function readReportFacts({
  book,
  classSubjectId,
  db,
  now,
  personIds,
  subjectKey,
  term,
}: {
  book: MarkBook;
  classSubjectId: string;
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
  subjectKey: string;
  term: YearRules["terms"][number];
}): Promise<Map<string, ReportFact[]>> {
  const skills = await readSkillFacts({
    classSubjectId,
    db,
    now,
    personIds,
    term,
    timeZone: book.timeZone,
  });

  return new Map(
    personIds.map((personId): [string, ReportFact[]] => {
      const { parts } = book.termOf(personId, { subjectKey, termKey: term.key });

      const marks = parts.flatMap(
        ({ assignmentId, cell: { from, value }, columnId, kind, title }): ReportFact[] =>
          value === null
            ? []
            : [{ assignmentId, from, id: columnId, is: "mark", kind, title, value }],
      );

      return [personId, [...marks, ...(skills.get(personId) ?? [])]];
    }),
  );
}
