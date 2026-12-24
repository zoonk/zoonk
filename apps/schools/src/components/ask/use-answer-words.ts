import { type NumbersAnswer } from "@zoonk/core/schools/ask/query-answer";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { useExtracted, useFormatter } from "next-intl";

type Part = NumbersAnswer["parts"][number];

/** What each number is called, by the place's own words where it has them. */
export function useNumberNames(words: Words | null) {
  const t = useExtracted();

  return {
    attendance: words?.attendance ?? t("Attendance"),
    away: words?.absences ?? t("Absences"),
    grades: words?.marks ?? t({ description: "The marks students got.", message: "Grades" }),
    questionsRight: t({
      description: "What a school's results are counted by: the questions its students got right.",
      message: "Questions right",
    }),
    students: t("Students"),
  };
}

/** A part's name: a place's own, or a day or a month as the reader's language says it. */
export function usePartName() {
  const formatDate = useFormatIsoDate();

  return ({ key, name }: Part, by: NumbersAnswer["query"]["by"]) => {
    if (name !== null) {
      return name;
    }

    if (by === "day") {
      return formatDate(key, "row");
    }

    return by === "month" ? formatDate(`${key}-01`, "rowMonth", { year: "never" }) : "";
  };
}

export function useFormatValue(unit: NumbersAnswer["unit"]) {
  const toShare = useFormatShare();
  const format = useFormatter();
  return (value: number) => (unit === "share" ? toShare(value) : format.number(value));
}

/** The answer in one sentence. The numbers come from our count, and the words from here: no model writes either. */
export function useAnswerSentence(words: Words | null) {
  const t = useExtracted();
  const names = useNumberNames(words);
  const toName = usePartName();
  const toShare = useFormatShare();
  const format = useFormatter();

  const sayOne = ({ parts, period, query, scope }: NumbersAnswer): string => {
    const value = parts[0]?.value ?? null;

    if (value === null) {
      return t("Too few students to say");
    }

    if (query.number === "students") {
      return t("{count, plural, one {# student} other {# students}}", { count: value });
    }

    if (query.number === "away") {
      return period?.from === period?.to
        ? t({
            description: "How many students missed one day of school.",
            message:
              "{count, plural, =0 {Nobody was away} one {# student was away} other {# students were away}}",
            values: { count: value },
          })
        : t({
            description: "How many days students were away in some weeks, added up.",
            message: "{count, plural, =0 {# absences} one {# absence} other {# absences}}",
            values: { count: value },
          });
    }

    return query.number === "attendance"
      ? t({
          description: "What part of the students came to school.",
          message: "{share} came",
          values: { share: toShare(value) },
        })
      : [
          toName(parts[0] ?? { before: null, key: "", name: "", value }, query.by) ||
            scope.join(", "),
          toShare(value),
        ]
          .filter(Boolean)
          .join(": ");
  };

  return (answer: NumbersAnswer): string => {
    const { parts, pointKey, query, scope, unit } = answer;
    const found = parts.find(({ key }) => key === pointKey);

    if (parts.length === 0) {
      return t("Nothing to show for that yet");
    }

    if (parts.length === 1) {
      return sayOne(answer);
    }

    if (!found || found.value === null) {
      return [names[query.number], ...scope].join(", ");
    }

    const name = toName(found, query.by);
    const value = unit === "share" ? toShare(found.value) : format.number(found.value);

    if (found.before !== null && (query.point === "fell" || query.point === "rose")) {
      const values = { before: toShare(found.before), name, value };

      return query.point === "fell"
        ? t({
            description:
              "{name} is a grade or a subject whose result fell since last term. The rest are shares.",
            message: "{name} fell the most, from {before} to {value}",
            values,
          })
        : t({
            description:
              "{name} is a grade or a subject whose result rose since last term. The rest are shares.",
            message: "{name} rose the most, from {before} to {value}",
            values,
          });
    }

    return query.point === "lowest"
      ? t({
          description: "{name} is a grade, a class, a subject or a day, and {value} its number.",
          message: "{name} has the lowest: {value}",
          values: { name, value },
        })
      : t({
          description: "{name} is a grade, a class, a subject or a day, and {value} its number.",
          message: "{name} has the highest: {value}",
          values: { name, value },
        });
  };
}
