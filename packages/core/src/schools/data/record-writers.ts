import { findColumnScale } from "../marks/book-cell";
import { type ColumnKind } from "../marks/cell";
import { type Scale } from "../places/place-schema";
import { readName } from "../places/read-name";
import { ruleFor } from "../places/rule-for";
import { isMarked, showMark } from "../places/scale-values";
import { type YearRules } from "../places/year-schema";

export type RecordMark = { subject: string; term: string; title: string; value: string };
export type RecordResult = { comment: string; subject: string; term: string; value: string };

/**
 * How a year writes a number, a subject and a term, in the language of whoever takes the records. A result
 * is on the scale of the grade it was earned in, which isn't always the one they're in.
 */
export function getWriters({
  gradeKey,
  language,
  rules,
}: {
  gradeKey: string;
  language: string;
  rules: YearRules;
}) {
  const inWords = { language, languages: rules.languages };

  const toValue = (value: number | null | undefined, earnedIn = gradeKey): string => {
    const { scales, stages } = rules;
    const scale: Scale | null = ruleFor({ grade: earnedIn, rules: scales, stages });

    if (value === null || value === undefined) {
      return "";
    }

    const shown = isMarked(scale) ? showMark({ language, scale, value }) : null;
    return shown ? [shown.number, shown.label].filter(Boolean).join(" ") : String(value);
  };

  return {
    /** A level by its own words, which a habit of work has apart from the grade's. */
    toMark: ({
      gradeKey: earnedIn = gradeKey,
      kind,
      value,
    }: {
      gradeKey?: string;
      kind: ColumnKind;
      value: number | string | null;
    }) => {
      if (typeof value !== "string") {
        return toValue(value, earnedIn);
      }

      const scale = findColumnScale(rules, { gradeKey: earnedIn }, kind);
      const level = scale?.kind === "levels" && scale.levels.find(({ key }) => key === value);
      return level ? readName({ ...inWords, name: level.label }) : value;
    },
    toSubject: (subjectKey: string) => {
      const subject = rules.subjects.find(({ key }) => key === subjectKey);
      return subject ? readName({ ...inWords, name: subject.name }) : subjectKey;
    },
    toTerm: (termKey: string) => {
      const term = rules.terms.find(({ key }) => key === termKey);
      return term ? readName({ ...inWords, name: term.name }) : termKey;
    },
    toValue,
  };
}

export type Writers = ReturnType<typeof getWriters>;
