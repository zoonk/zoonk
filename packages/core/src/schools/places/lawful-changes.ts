import { type Place } from "./find-place";
import { isGrownUp } from "./grown-ups";
import { type AttendanceMinimum, type Grade } from "./place-schema";
import { matchGrade, ruleFor, rulesFor } from "./rule-for";
import { getPassMark, getPassShare, isMarked } from "./scale-values";
import { type Source } from "./source-schema";

/** A rule of the place the school's own changes would go below. */
export type BrokenRule = {
  asked: number | null;
  grade: string;
  least: number | null;
  rule: "attendance" | "days" | "hours" | "minutes" | "pass-mark" | "passing" | "sessions";
  source: Source;
};

const ROUNDING_NOISE = 1e-9;

type Places = { chosen: Place; official: Place };

function listGrades(place: Place): Grade[] {
  return place.stages.flatMap((stage) => stage.grades);
}

/**
 * Every grade of the school beside the place's own, which holds the law for it. A place's files are about schools, so
 * a grade of grown-ups that isn't one of theirs has none.
 */
function pairGrades({ chosen, official }: Places) {
  const own = new Set(listGrades(official).map(({ key }) => key));

  return listGrades(chosen)
    .filter((grade) => own.has(grade.key) || !isGrownUp(grade))
    .map((grade) => ({
      grade: grade.key,
      lawGrade: matchGrade({ grade, stages: official.stages })?.key ?? grade.key,
    }));
}

function isWeaker({ asked, law }: { asked: AttendanceMinimum | null; law: AttendanceMinimum }) {
  return (
    !asked ||
    asked.over !== law.over ||
    asked.share < law.share ||
    (asked.planFrom ?? asked.share) < (law.planFrom ?? law.share) ||
    (law.decides && !asked.decides)
  );
}

function findBrokenAttendance({ chosen, official }: Places) {
  return pairGrades({ chosen, official }).flatMap(({ grade, lawGrade }): BrokenRule[] => {
    const asked = ruleFor({ grade, rules: chosen.attendance.minimums, stages: chosen.stages });

    const law = ruleFor({
      grade: lawGrade,
      rules: official.attendance.minimums,
      stages: official.stages,
    });

    return law?.source && isWeaker({ asked, law })
      ? [
          {
            asked: asked?.share ?? null,
            grade,
            least: law.share,
            rule: "attendance",
            source: law.source,
          },
        ]
      : [];
  });
}

function findBrokenMinimums({ chosen, official }: Places) {
  return pairGrades({ chosen, official }).flatMap(({ grade, lawGrade }) => {
    const own = rulesFor({ grade, rules: chosen.minimums, stages: chosen.stages });
    const laws = rulesFor({ grade: lawGrade, rules: official.minimums, stages: official.stages });

    return laws.flatMap((law): BrokenRule[] => {
      const asked = own.find(({ unit }) => unit === law.unit)?.amount ?? null;

      return law.source && law.amount > (asked ?? 0)
        ? [{ asked, grade, least: law.amount, rule: law.unit, source: law.source }]
        : [];
    });
  });
}

/** Marks can't hold a child the law moves on, and nobody passes by default where it asks for marks. */
function findBrokenPassing({ chosen, official }: Places) {
  return pairGrades({ chosen, official }).flatMap(({ grade, lawGrade }): BrokenRule[] => {
    const asked = ruleFor({ grade, rules: chosen.passing, stages: chosen.stages });
    const law = ruleFor({ grade: lawGrade, rules: official.passing, stages: official.stages });

    return law?.source && (law.kind === "always") !== (asked?.kind === "always")
      ? [{ asked: null, grade, least: null, rule: "passing", source: law.source }]
      : [];
  });
}

/**
 * A grade's age finds its law, so one of the place's own grades keeps the age it has there. Where nobody
 * prepared the place there's no law to find, and its schools say how old their grades are.
 */
export function findAgeIssues({ chosen, official }: Places): string[] {
  if (!official.prepared) {
    return [];
  }

  const ages = new Map(listGrades(official).map(({ age, key }) => [key, age]));

  return listGrades(chosen)
    .filter(({ age, key }) => ages.has(key) && ages.get(key) !== age)
    .map(({ key }) => `Grade ${key} is for age ${ages.get(key)} here`);
}

/** Under a legal minimum, only the law says which absences it ignores and what its codes mean. */
export function findCodeIssues({ chosen, official }: Places): string[] {
  const codes = new Map(official.attendance.codes.map((code) => [code.key, code]));
  const hasLaw = official.attendance.minimums.some(({ source }) => source);

  const changed = chosen.attendance.codes.filter(({ key, leftOut, meaning }) => {
    const law = codes.get(key);
    return (leftOut && !law?.leftOut) || (law && law.meaning !== meaning);
  });

  return hasLaw ? changed.map(({ key }) => `The law doesn't let ${key} count this way`) : [];
}

/** 70 of 100 is 7 of 10: a law's pass mark holds on any scale. */
function findBrokenPassMarks({ chosen, official }: Places) {
  return pairGrades({ chosen, official }).flatMap(({ grade, lawGrade }): BrokenRule[] => {
    const asked = ruleFor({ grade, rules: chosen.scales, stages: chosen.stages });
    const law = ruleFor({ grade: lawGrade, rules: official.scales, stages: official.stages });

    if (!law?.source || !isMarked(law) || !isMarked(asked)) {
      return [];
    }

    return (getPassShare(asked) ?? 0) + ROUNDING_NOISE < (getPassShare(law) ?? 0)
      ? [
          {
            asked: getPassMark(asked),
            grade,
            least: getPassMark(law),
            rule: "pass-mark",
            source: law.source,
          },
        ]
      : [];
  });
}

export function findBrokenRules(places: Places): BrokenRule[] {
  return [
    ...findBrokenAttendance(places),
    ...findBrokenMinimums(places),
    ...findBrokenPassing(places),
    ...findBrokenPassMarks(places),
  ];
}
