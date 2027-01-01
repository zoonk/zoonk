import { toQuery as toPlainQuery } from "@/lib/to-query";
import {
  type AskedSquare,
  type AskedTownSquare,
  type AskedUse,
} from "@zoonk/core/schools/results/get-results";
import { type Measure } from "@zoonk/core/schools/results/see-results";
import { EVERY_DAY } from "@zoonk/core/schools/results/town-source";
import { isUuid } from "@zoonk/utils/uuid";

type Search = Record<string, string[] | string | undefined>;

const pick = (value: Search[string]) => (typeof value === "string" && value ? value : null);

/** Results has two pages: what students learn, and how much they do. */
export const USE = "use";

export const isUse = ({ show }: Search) => show === USE;

const MONTH = /^\d{4}-\d{2}-01$/u;

/** The first day of one. Null for the last with any work. */
export function readMonth({ month }: Search): string | null {
  const asked = pick(month);
  return asked && MONTH.test(asked) ? asked : null;
}

export function getUsePath(month?: string) {
  return `/results${toPlainQuery({ month, show: USE })}` as const;
}

/** Null when the address doesn't say one square. */
export function readUseSquare(search: Search): AskedUse | null {
  const [gradeKey, subjectKey] = [pick(search.grade), pick(search.subject)];
  const month = readMonth(search);
  const schoolId = search.town ?? search.school;

  return gradeKey && subjectKey && month && isUuid(schoolId)
    ? { gradeKey, isTown: search.town !== undefined, month, schoolId, subjectKey }
    : null;
}

/** How much one grade does in one subject: each class of a school, or each school of a town. */
export function getUseSquarePath({ gradeKey, isTown, month, schoolId, subjectKey }: AskedUse) {
  const query = new URLSearchParams({
    grade: gradeKey,
    month,
    [isTown ? "town" : "school"]: schoolId,
    subject: subjectKey,
  });

  return `/results/use?${query.toString()}` as const;
}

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

/** The test or `days` a town's page is looked at by. Null for the first there is. */
export function readSource({ show }: Search): string | null {
  return show === EVERY_DAY || (typeof show === "string" && isUuid(show)) ? show : null;
}

export function getTownPath({ source }: { source: string }) {
  return `/results?${new URLSearchParams({ show: source }).toString()}` as const;
}

/** Null when the address doesn't say one square of one town. */
export function readTownSquare(search: Search): AskedTownSquare | null {
  const [gradeKey, subjectKey] = [pick(search.grade), pick(search.subject)];
  const insideId = pick(search.in);

  return gradeKey && subjectKey && isUuid(search.town) && (!insideId || isUuid(insideId))
    ? { gradeKey, insideId, schoolId: search.town, source: readSource(search), subjectKey }
    : null;
}

/** One grade in one subject across a town, or in one of its schools. */
export function getTownSquarePath({
  gradeKey,
  insideId,
  schoolId,
  source,
  subjectKey,
}: Omit<AskedTownSquare, "source"> & { source: string }) {
  const query = new URLSearchParams({
    grade: gradeKey,
    ...(insideId && { in: insideId }),
    show: source,
    subject: subjectKey,
    town: schoolId,
  });

  return `/results/town?${query.toString()}` as const;
}
