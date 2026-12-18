import { type MistakeCause } from "@zoonk/db";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type Outcome, getFormats } from "./export-formats";
import { questionWords, scoreWords, unsureWords } from "./export-score-words";

async function outcomeWords(locale: string): Promise<Record<Outcome, string>> {
  const t = await getExtracted({ locale });

  return {
    blank: t({
      description:
        '[answer-status] How an answer went, in a learner\'s exported mock exam file, like "Question 3 · Blank".',
      id: "mockExportOutcomeBlank",
      message: "Blank",
    }),
    partial: t({
      description:
        "[answer-status] How an answer went, in a learner's exported mock exam file: it earned part of its points.",
      id: "mockExportOutcomePartial",
      message: "Partly right",
    }),
    right: t({
      description: "[answer-status] How an answer went, in a learner's exported mock exam file.",
      id: "mockExportOutcomeRight",
      message: "Right",
    }),
    wrong: t({
      description: "[answer-status] How an answer went, in a learner's exported mock exam file.",
      id: "mockExportOutcomeWrong",
      message: "Wrong",
    }),
  };
}

/** How many answers went each way, as a column or before a count: a different word from one answer's verdict in some languages. */
async function tallyWords(locale: string): Promise<Record<Outcome, string>> {
  const t = await getExtracted({ locale });

  return {
    blank: t({
      description:
        '[answer-count] A column heading or the label before a count in a learner\'s exported mock exam file: how many answers were left blank, like "Blank: 13". In languages with gender or number, agree with "answers".',
      id: "mockExportTallyBlank",
      message: "Blank",
    }),
    partial: t({
      description:
        '[answer-count] A column heading or the label before a count in a learner\'s exported mock exam file: how many answers were partly right, like "Partly right: 2". In languages with gender or number, agree with "answers".',
      id: "mockExportTallyPartial",
      message: "Partly right",
    }),
    right: t({
      description:
        '[answer-count] A column heading or the label before a count in a learner\'s exported mock exam file: how many answers were right, like "Right: 51". In languages with gender or number, agree with "answers".',
      id: "mockExportTallyRight",
      message: "Right",
    }),
    wrong: t({
      description:
        '[answer-count] A column heading or the label before a count in a learner\'s exported mock exam file: how many answers were wrong, like "Wrong: 26". In languages with gender or number, agree with "answers".',
      id: "mockExportTallyWrong",
      message: "Wrong",
    }),
  };
}

async function causeWords(locale: string): Promise<Record<MistakeCause | "unsorted", string>> {
  const t = await getExtracted({ locale });

  return {
    gap: t({
      description:
        "Why the learner got a question wrong: they didn't know the content yet. Not missing course content.",
      message: "Didn’t know it",
    }),
    guess: t({
      description:
        "Why the learner got a question wrong, as a short tag on a mistake card: they guessed.",
      message: "Guessed",
    }),
    misread: t({
      description: "Why the learner got a question wrong: they misread the question.",
      message: "Misread",
    }),
    time: t({
      description:
        "Why the learner got a question wrong, as a short tag on a mistake card: they ran out of time.",
      message: "Ran out of time",
    }),
    trap: t({
      description:
        "Why the learner got a question wrong, as a short tag on a mistake card: they fell for a trap in the question.",
      message: "Fell for a trap",
    }),
    unsorted: t("Not sorted yet"),
  };
}

async function columnWords(locale: string, tally: Record<Outcome, string>) {
  const t = await getExtracted({ locale });

  return {
    blank: tally.blank,
    partial: tally.partial,
    questions: t({
      description:
        "[count-label] A column in a table of a learner's exported mock exam file: how many questions each topic had.",
      id: "mockExportQuestionsColumn",
      message: "Questions",
    }),
    right: tally.right,
    score: t({
      description:
        "A column in a table of a learner's exported mock exam file: the subject's score.",
      message: "Score",
    }),
    seconds: t({
      description:
        "A column in a table of a learner's exported mock exam file: the average time spent on each question, in seconds.",
      message: "Seconds per question",
    }),
    subject: t("Subject"),
    topic: t("Topic"),
    unsure: t({
      description:
        "A toggle button in a mock exam: marks the current answer as one the learner isn't sure of, to check before handing in. Its label stays the same when pressed.",
      message: "Not sure",
    }),
    wrong: tally.wrong,
  };
}

async function headingWords(locale: string) {
  const t = await getExtracted({ locale });

  return {
    byCause: t({
      description:
        "A heading in a learner's exported mock exam file: why the wrong answers went wrong.",
      message: "Why the misses happened",
    }),
    bySubject: t("By subject"),
    byTopic: t("By topic"),
    movedTopics: t({
      description:
        "In a learner's exported mock exam file: the topics the study plan moved earlier after it.",
      message: "Topics your plan moved earlier",
    }),
    partsHeading: t({
      description: "A heading in a learner's exported mock exam file: the exam's scored parts.",
      message: "Parts",
    }),
    planHeading: t("Your plan"),
    questionsHeading: t({
      description:
        "A heading in a learner's exported mock exam file: every question to go over, in full.",
      message: "Questions to review",
    }),
    rightAndSure: t({
      description:
        "A heading in a learner's exported mock exam file: the questions answered right without marking them as unsure.",
      message: "Right and sure",
    }),
    scoreLabel: t({
      description: "The label before a mock exam's score in a learner's exported file.",
      message: "Score",
    }),
    speakingHeading: t({
      description: "A heading in a learner's exported mock exam file: the speaking paper.",
      message: "Speaking",
    }),
    textsHeading: t({
      description:
        "A heading in a learner's exported mock exam file: the passages several questions share.",
      message: "Texts",
    }),
    writingHeading: t({
      description:
        "A heading in a learner's exported mock exam file: the written answers and their grades.",
      message: "Writing",
    }),
  };
}

async function labelWords(locale: string) {
  const t = await getExtracted({ locale });

  return {
    answerKey: (isTrue: boolean, rightWrong: boolean) => {
      if (rightWrong) {
        return t("{judgment, select, right {Right} other {Wrong}}", {
          judgment: isTrue ? "right" : "wrong",
        });
      }

      return isTrue ? t("True") : t("False");
    },
    blankRule: t("Blank answers count as wrong."),
    estimateRule: t(
      "The estimate uses the difficulty of the questions you answered. Getting them all right can still leave room for a higher score on a harder test.",
    ),
    explanation: t({
      description: "Before why an answer is right, in a learner's exported mock exam file.",
      message: "Why",
    }),
    hasPicture: t({
      description:
        "In a learner's exported mock exam file, beside a question whose picture or chart the file can't show.",
      message: "It had a picture this file leaves out.",
    }),
    rightAnswer: t("Right answer"),
    source: t({
      description: "Before where a question comes from, in a learner's exported mock exam file.",
      message: "Source",
    }),
    yourAnswer: t("Your answer"),
    yourText: t({
      description: "Before the learner's own essay in their exported mock exam file.",
      message: "Your text",
    }),
  };
}

/** What a learner's exported mock says, in their language: the file's headings, labels and lines. */
export async function loadExportWords(locale: string) {
  const { number } = getFormats(locale);

  const date = new Intl.DateTimeFormat(getFormattingLocale(locale), {
    dateStyle: "long",
    timeZone: "UTC",
  });

  const [outcome, tally] = await Promise.all([outcomeWords(locale), tallyWords(locale)]);

  const [causes, columns, headings, labels, questions, scores, unsure] = await Promise.all([
    causeWords(locale),
    columnWords(locale, tally),
    headingWords(locale),
    labelWords(locale),
    questionWords(locale),
    scoreWords(locale),
    unsureWords(locale, tally),
  ]);

  return {
    ...headings,
    ...labels,
    ...questions,
    ...scores,
    ...unsure,
    causes,
    columns,
    count: (value: number) => number.format(value),
    date: (iso: string) => date.format(new Date(`${iso}T00:00:00Z`)),
    outcome,
  };
}

export type ExportWords = Awaited<ReturnType<typeof loadExportWords>>;
