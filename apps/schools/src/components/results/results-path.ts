import { type AskedSquare } from "@zoonk/core/schools/results/get-results";
import { type Measure } from "@zoonk/core/schools/results/see-results";
import { isUuid } from "@zoonk/utils/uuid";

type Search = Record<string, string[] | string | undefined>;

const pick = (value: Search[string]) => (typeof value === "string" && value ? value : null);

export function readMeasure({ show }: Search): Measure | null {
  return show === "answers" || show === "marks" ? show : null;
}

export function readTerm({ term }: Search): string | null {
  return pick(term);
}

/** Null when the address doesn't say one square. */
export function readSquare(search: Search): AskedSquare | null {
  const [gradeKey, subjectKey] = [pick(search.grade), pick(search.subject)];

  return gradeKey && subjectKey && isUuid(search.school)
    ? { gradeKey, schoolId: search.school, subjectKey, termKey: readTerm(search) }
    : null;
}

export function getResultsPath({ measure, termKey }: { measure: Measure; termKey: string }) {
  return `/results?${new URLSearchParams({ show: measure, term: termKey }).toString()}` as const;
}

type Square = AskedSquare & { measure: Measure };

function toQuery({ gradeKey, measure, schoolId, subjectKey, termKey }: Square) {
  return new URLSearchParams({
    grade: gradeKey,
    school: schoolId,
    show: measure,
    subject: subjectKey,
    ...(termKey && { term: termKey }),
  });
}

/** One grade in one subject. */
export function getSquarePath(square: Square) {
  return `/results/square?${toQuery(square).toString()}` as const;
}

/** Who needs a hand with one of a square's skills. */
export function getStuckPath({ skillId, ...square }: Square & { skillId: string }) {
  const query = toQuery(square);
  query.set("skill", skillId);
  return `/results/skill?${query.toString()}` as const;
}
