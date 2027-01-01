import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { WIDTHS } from "./column-widths";
import { type Column } from "./write-workbook";

/** How well. */
export async function getLearningColumns(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  return {
    asked: {
      heading: t({
        description: "Over a column: how many questions a student answered.",
        message: "Questions answered",
      }),
      kind: "number",
      meaning: t("How many of its questions the student answered. Empty when it has none to mark."),
      width: WIDTHS.number,
    },
    average: {
      heading: t({ description: "Over a column of average grades.", message: "Average grade" }),
      kind: "number",
      meaning: t(
        "The average of the class’s closed grades, on the school’s own scale. Empty when grades are letters or words.",
      ),
      width: WIDTHS.number,
    },
    averageBefore: {
      heading: t({
        description: "Over a column of average grades in the school term before.",
        message: "Average grade, term before",
      }),
      kind: "number",
      meaning: t("The same average in the term before."),
      width: WIDTHS.number,
    },
    change: {
      heading: t({
        description: "Over a column: by how many points a share rose or fell.",
        message: "Points up or down",
      }),
      kind: "number",
      meaning: t(
        "By how many points the right answers rose or fell since the test before, on the questions both asked, or since the three months before.",
      ),
      width: WIDTHS.number,
    },
    gettingThere: {
      heading: t({
        description:
          "[skill-level] A student got about half of the last questions on a skill right.",
        message: "Getting there",
      }),
      kind: "number",
      meaning: t("How many students are getting there."),
      width: WIDTHS.number,
    },
    knows: {
      heading: t({
        description: "[skill-level] A student got most of the last questions on a skill right.",
        message: "Knows it",
      }),
      kind: "number",
      meaning: t("How many students know it."),
      width: WIDTHS.number,
    },
    lastAnswers: {
      heading: t({
        description:
          "Over a column: how many of a student's last answers are counted, four at most.",
        message: "Last answers",
      }),
      kind: "number",
      meaning: t(
        "How many of the student’s last answers on this skill the level comes from: four at most.",
      ),
      width: WIDTHS.number,
    },
    lastOn: {
      heading: t({
        description: "Over a column: the day a student last answered about a skill.",
        message: "Last day",
      }),
      kind: "day",
      meaning: t("The day of the student’s last answer on this skill."),
      width: WIDTHS.number,
    },
    level: {
      heading: t({
        description: "Over a column: whether a student knows a skill.",
        message: "Level",
      }),
      kind: "text",
      meaning: t(
        "Where the student stands on this skill. Empty after a single answer, which says nothing yet.",
      ),
      width: WIDTHS.short,
    },
    needsHand: {
      heading: t({
        description: "[skill-level] A student got most of the last questions on a skill wrong.",
        message: "Needs a hand",
      }),
      kind: "number",
      meaning: t("How many students need a hand with it."),
      width: WIDTHS.number,
    },
    right: {
      heading: t({
        description: "Over a column: how many questions a student got right.",
        message: "Answered right",
      }),
      kind: "number",
      meaning: t("How many of those the student got right."),
      width: WIDTHS.number,
    },
    rightShare: {
      heading: t({
        description:
          "[accuracy-rate] Over a column: what part of their questions students got right.",
        message: "Right answers",
      }),
      kind: "percent",
      meaning: t("What part of the questions students got right the first time."),
      width: WIDTHS.number,
    },
    rightShareBefore: {
      heading: t({
        description:
          "Over a column: what part of their questions students got right in the school term before.",
        message: "Right answers, term before",
      }),
      kind: "percent",
      meaning: t("The same in the term before."),
      width: WIDTHS.number,
    },
    students: {
      heading: t("Students"),
      kind: "number",
      meaning: t("How many students those numbers are from."),
      width: WIDTHS.number,
    },
  } as const satisfies Record<string, Column>;
}
