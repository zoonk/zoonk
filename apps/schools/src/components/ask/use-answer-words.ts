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
    familiesWaiting: t("Messages from families"),
    grades: words?.marks ?? t({ description: "The marks students got.", message: "Grades" }),
    nextFree: t({
      description: "The next day a class has nothing planned.",
      message: "Next free class",
    }),
    plans: t({ description: "What a class is going to be taught.", message: "Plan" }),
    questionsRight: t({
      description: "What a school's results are counted by: the questions its students got right.",
      message: "Questions right",
    }),
    students: t("Students"),
    topic: t({ description: "A school's official topics.", message: "Library" }),
    unexplained: t({ description: "Students who aren't at school today.", message: "Not here" }),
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

  const sayOne = ({ parts, period, query }: NumbersAnswer): string => {
    const value = parts[0]?.value ?? null;

    if (value === null) {
      return t("Too few students to say");
    }

    if (query.kind === "students") {
      return t("{count, plural, one {# student} other {# students}}", { count: value });
    }

    if (query.kind === "unexplained") {
      return t({
        description: "How many students are away today without anybody saying why.",
        message:
          "{count, plural, =0 {Nobody is away without a reason} one {# student is away and nobody said why} other {# students are away and nobody said why}}",
        values: { count: value },
      });
    }

    if (query.kind === "familiesWaiting") {
      return t({
        description: "Messages from families that nobody at school opened since yesterday.",
        message:
          "{count, plural, =0 {Every message from before today was opened} one {# family wrote before today and nobody opened it} other {# families wrote before today and nobody opened it}}",
        values: { count: value },
      });
    }

    if (query.kind === "away") {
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

    return query.kind === "attendance"
      ? t({
          description: "What part of the students came to school.",
          message: "{share} came",
          values: { share: toShare(value) },
        })
      : [(parts[0] && toName(parts[0], query.by)) || names[query.kind], toShare(value)].join(": ");
  };

  /** It asked what fell or rose, and nothing did. */
  const sayNoChange = ({ parts, query }: NumbersAnswer): string => {
    if (parts.every(({ before }) => before === null)) {
      return t({
        description: "Somebody asked what fell or rose, in a school's first term.",
        message: "Nothing to compare with yet",
      });
    }

    return query.point === "fell"
      ? t({
          description: "No grade or subject has a lower result than last term.",
          message: "Nothing fell since last term",
        })
      : t({
          description: "No grade or subject has a higher result than last term.",
          message: "Nothing rose since last term",
        });
  };

  return (answer: NumbersAnswer): string => {
    const { parts, pointKey, query, unit } = answer;
    const isResult = query.kind === "grades" || query.kind === "questionsRight";
    const found = parts.find(({ key }) => key === pointKey);

    if (parts.length === 0) {
      return t("Nothing to show for that yet");
    }

    if (parts.length === 1) {
      return sayOne(answer);
    }

    if (!found || found.value === null) {
      return isResult && (query.point === "fell" || query.point === "rose")
        ? sayNoChange(answer)
        : names[query.kind];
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
