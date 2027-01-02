import { type Change, type NumbersAnswer } from "@zoonk/core/schools/ask/query-answer";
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
    plans: t("Lesson plans"),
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

/** Whether it changed, with the numbers it went between. */
function useSayChange() {
  const t = useExtracted();
  const toShare = useFormatShare();

  const sayTooFew = (by: NumbersAnswer["query"]["by"]) => {
    if (by === "month") {
      return t({
        description: "Somebody asked if attendance is changing, and the school year just began.",
        message: "Not enough months yet",
      });
    }

    return t({
      description: "Somebody asked what fell or rose, in a school's first term.",
      message: "Nothing to compare with yet",
    });
  };

  const saySome = ({ count, of, way }: Extract<Change, { is: "some" }>) => {
    const values = { count: String(count), total: String(of) };

    if (count === 0) {
      return way === "fell"
        ? t({ description: "No grade, class or subject has a lower number.", message: "None fell" })
        : t({
            description: "No grade, class or subject has a higher number.",
            message: "None rose",
          });
    }

    return way === "fell"
      ? t({
          description:
            "How many of some grades, classes or subjects have a lower number than before.",
          message: "{count} of {total} fell",
          values,
        })
      : t({
          description:
            "How many of some grades, classes or subjects have a higher number than before.",
          message: "{count} of {total} rose",
          values,
        });
  };

  return (change: Change, by: NumbersAnswer["query"]["by"]): string => {
    switch (change.is) {
      case "cameBack":
        return t({
          description:
            "A share, such as attendance, ended where it began. {away} is how far it went in between.",
          message: "It’s back at {value}, after {away}",
          values: { away: toShare(change.away), value: toShare(change.value) },
        });
      case "fell":
        return t({
          description: "A share, such as attendance or a class's grades, is lower than before.",
          message: "It fell from {before} to {value}",
          values: { before: toShare(change.before), value: toShare(change.value) },
        });
      case "rose":
        return t({
          description: "A share, such as attendance or a class's grades, is higher than before.",
          message: "It rose from {before} to {value}",
          values: { before: toShare(change.before), value: toShare(change.value) },
        });
      case "some":
        return saySome(change);
      case "stayed": {
        const [low, high] = [toShare(change.low), toShare(change.high)];

        return low === high
          ? t({
              description: "A share, such as attendance, hardly changed.",
              message: "It stayed at {value}",
              values: { value: low },
            })
          : t({
              description:
                "A share, such as attendance, hardly changed. The two are a point apart.",
              message: "It stayed between {low} and {high}",
              values: { high, low },
            });
      }
      case "tooFew":
        return sayTooFew(by);
      default:
        return change satisfies never;
    }
  };
}

/** The answer in one sentence. The numbers come from our count, and the words from here: no model writes either. */
export function useAnswerSentence(words: Words | null) {
  const t = useExtracted();
  const names = useNumberNames(words);
  const toName = usePartName();
  const sayChange = useSayChange();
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

  return (answer: NumbersAnswer): string => {
    const { change, notBySubject, parts, pointKey, query, unit } = answer;
    const found = parts.find(({ key }) => key === pointKey);

    if (notBySubject) {
      return t({
        description:
          "Somebody asked who missed one subject, in a school that takes attendance once a day.",
        message: "This is only counted for the whole day, not by subject",
      });
    }

    if (parts.length === 0) {
      return t("Nothing to show for that yet");
    }

    if (change && parts.some(({ value }) => value !== null)) {
      return sayChange(change, query.by);
    }

    if (parts.length === 1) {
      return sayOne(answer);
    }

    if (!found || found.value === null) {
      return names[query.kind];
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
