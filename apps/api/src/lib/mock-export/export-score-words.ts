import { getExtracted } from "next-intl/server";
import { type Outcome, getFormats } from "./export-formats";

export async function questionWords(locale: string) {
  const t = await getExtracted({ locale });
  const { number } = getFormats(locale);

  return {
    lose: (points: number) =>
      t({
        description:
          'What a wrong answer to one question takes away, in a learner\'s exported mock exam file, like "−1 if wrong".',
        message: "−{points} if wrong",
        values: { points: number.format(points) },
      }),
    question: (value: number) =>
      t({
        description:
          "A question's heading in a learner's exported mock exam file, like \"Question 7\".",
        message: "Question {number}",
        values: { number: String(value) },
      }),
    seconds: (value: number) =>
      t({
        description:
          'Time spent on one question, in a learner\'s exported mock exam file, like "42 s".',
        message: "{seconds} s",
        values: { seconds: number.format(value) },
      }),
    text: (index: number) =>
      t({
        description:
          "A shared passage's label in a learner's exported mock exam file, like \"Text 2\".",
        message: "Text {number}",
        values: { number: String(index) },
      }),
    worth: (points: number) =>
      t({
        description:
          'What a right answer to one question earns, in a learner\'s exported mock exam file, like "2 points".',
        message: "{points, plural, one {# point} other {# points}}",
        values: { points },
      }),
  };
}

export async function scoreWords(locale: string) {
  const t = await getExtracted({ locale });
  const { number, percent } = getFormats(locale);

  return {
    estimate: (low: number, high: number, min: number, max: number) =>
      t({
        description:
          "A mock exam's estimated score in a learner's exported file, like \"440–510 estimated, on a scale of 0 to 1,000\".",
        message: "{low}–{high} estimated, on a scale of {min} to {max}",
        values: {
          high: number.format(high),
          low: number.format(low),
          max: number.format(max),
          min: number.format(min),
        },
      }),
    estimatedOf: (low: number, high: number, max: number) =>
      t({
        description:
          'An estimated score out of a maximum in a learner\'s exported mock exam file, like "68–72 of 100, estimated".',
        message: "{score} of {max}, estimated",
        values: {
          max: number.format(max),
          score: low === high ? number.format(low) : `${number.format(low)}–${number.format(high)}`,
        },
      }),
    lastMock: (score: number) => t("Your last mock exam: {score}", { score: number.format(score) }),
    leftAtTimeout: (count: number) =>
      t({
        description: "A mock exam's result: its questions left unanswered when time ran out.",
        message:
          "{count, plural, one {# question was} other {# questions were}} left when time ran out.",
        values: { count },
      }),
    minimum: (earned: number, max: number, minimum: number, met: boolean | null) =>
      t({
        description:
          "A scored part of a mock exam in a learner's exported file, like \"26 of 40 points (minimum 8: reached)\". A shortened mock doesn't judge the minimum, so it shows none of the two words.",
        message:
          "{earned} of {max} points (minimum {minimum}{met, select, true {: reached} false {: not reached} other {}})",
        values: {
          earned: number.format(earned),
          max: number.format(max),
          met: met === null ? "unjudged" : String(met),
          minimum: number.format(minimum),
        },
      }),
    mockTitle: (value: number) => t("Mock exam {number}", { number: String(value) }),
    objectivePart: (earned: number, asked: number) =>
      t({
        description:
          "In a learner's exported mock exam file, under the whole exam's score: the points of its objective questions alone, like \"Objective questions: 16 of 28 points\".",
        message: "Objective questions: {earned} of {asked} points",
        values: { asked: number.format(asked), earned: number.format(earned) },
      }),
    of: (earned: number, total: number) =>
      t("{correct} of {total}", { correct: number.format(earned), total: number.format(total) }),
    penaltyRule: (share: number) =>
      t({
        description:
          "How an exam scores, in a learner's exported mock exam file. The share is a percent, like 100% when a wrong answer cancels a right one.",
        message:
          "Each wrong answer takes away {share} of a right answer’s points. A blank answer takes away nothing.",
        values: { share: percent.format(share) },
      }),
    points: (earned: number, total: number) =>
      t({
        description:
          'A score in points in a learner\'s exported mock exam file, like "104 of 170 points".',
        message: "{earned} of {total} points",
        values: { earned: number.format(earned), total: number.format(total) },
      }),
    preparation: (before: number, after: number) =>
      t({
        description:
          "How ready for the exam the learner's study plan says they are, before and after a mock, in their exported file.",
        message: "Your preparation: {before} → {after}",
        values: { after: percent.format(after), before: percent.format(before) },
      }),
    scaledScore: (score: string) =>
      t({
        description:
          "In a learner's exported mock exam file, under the score: the same result on the exam's own scale, like \"On the exam's scale: 68–72 of 100, estimated\".",
        message: "On the exam’s scale: {score}",
        values: { score },
      }),
    strongest: (subject: string) =>
      t({
        description: "A mock exam's best subject, in a learner's exported file.",
        message: "Strongest: {subject}",
        values: { subject },
      }),
    workOn: (subject: string) =>
      t({
        description: "A mock exam's weakest subject, in a learner's exported file.",
        message: "Work on: {subject}",
        values: { subject },
      }),
    writtenRange: (low: number, high: number, max: number) =>
      t({
        description:
          "A written part's estimated points in a learner's exported mock exam file, like \"51–56 of 100 points, estimated\".",
        message: "{low}–{high} of {max} points, estimated",
        values: { high: number.format(high), low: number.format(low), max: number.format(max) },
      }),
  };
}

export async function unsureWords(locale: string, tally: Record<Outcome, string>) {
  const t = await getExtracted({ locale });
  const { number } = getFormats(locale);

  return {
    notSure: (count: number) =>
      t({
        description:
          "A heading in a learner's exported mock exam file: the answers the learner marked as unsure.",
        message: "Not sure: {count}",
        values: { count: number.format(count) },
      }),
    skipLessons: (count: number) =>
      t({
        description:
          "In a learner's exported mock exam file: lessons the study plan offers to skip after it.",
        message: "{count, plural, one {# lesson you can skip} other {# lessons you can skip}}",
        values: { count },
      }),
    sureRight: (right: number, answered: number) =>
      t({
        description:
          'In a learner\'s exported mock exam file: how the answers they were sure of went, like "Sure: 102 of 117 right".',
        message: "Sure: {right} of {answered} right",
        values: { answered: number.format(answered), right: number.format(right) },
      }),
    unsureBlanking: (gain: number) =>
      t({
        description:
          'In a learner\'s exported mock exam file, on an exam where a wrong answer costs points: what leaving the unsure answers blank would have changed, like "-17".',
        message: "Leaving them blank would have changed your score by {gain}.",
        values: { gain: `${gain > 0 ? "+" : ""}${number.format(gain)}` },
      }),
    unsureSplit: (counts: Record<Outcome, number>) =>
      (["right", "wrong", "partial", "blank"] as const)
        .filter((key) => counts[key] > 0)
        .map((key) => `${tally[key]}: ${number.format(counts[key])}`)
        .join(" · "),
  };
}
