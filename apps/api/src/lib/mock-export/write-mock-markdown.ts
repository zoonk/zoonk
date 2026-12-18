import { type MockExport } from "@zoonk/core/exams/mocks/get-mock-export";
import { oneLine, sharedPenalty, writeQuestion, writeRightLine } from "./export-questions";
import { writeBreakdown, writeSummary, writeUnsure } from "./export-summary";
import { type ExportWords, loadExportWords } from "./export-words";

function writeQuestions({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  const textNumbers = new Map(file.texts.map((text, index) => [text.id, index + 1]));
  const rightWrong = file.scoring.trueFalseLabels === "rightWrong";
  const ownPenalty = sharedPenalty(file.questions) === null;

  const toReview = file.questions.filter(
    (question) => question.outcome !== "right" || question.notSure,
  );

  const rightAndSure = file.questions.filter(
    (question) => question.outcome === "right" && !question.notSure,
  );

  return [
    ...(toReview.length > 0 ? ["", `## ${words.questionsHeading}`, ""] : []),
    ...toReview.flatMap((question) =>
      writeQuestion({
        ownPenalty,
        question,
        rightWrong,
        textNumber: question.textId ? (textNumbers.get(question.textId) ?? null) : null,
        words,
      }),
    ),
    ...(rightAndSure.length > 0
      ? [
          "",
          `## ${words.rightAndSure}`,
          "",
          ...rightAndSure.map((question) => writeRightLine({ question, words })),
        ]
      : []),
  ];
}

function writeTexts({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  if (file.texts.length === 0) {
    return [];
  }

  return [
    "",
    `## ${words.textsHeading}`,
    ...file.texts.flatMap((text, index) => [
      "",
      `### ${[words.text(index + 1), text.title].filter(Boolean).join(" · ")}`,
      ...(text.text ? ["", text.text.trim()] : []),
      ...(text.transcript ?? []).map((line) => `- ${line.speaker}: ${oneLine(line.text)}`),
      ...(text.source ? ["", `${words.source}: ${text.source}`] : []),
    ]),
  ];
}

/** A grade's range, or one number when both ends agree. */
function essayScore(total: { high: number; low: number }, max: number, words: ExportWords) {
  return total.low === total.high
    ? words.points(total.low, max)
    : words.writtenRange(total.low, total.high, max);
}

function writeEssays({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  if (file.essays.length === 0) {
    return [];
  }

  return [
    "",
    `## ${words.writingHeading}`,
    ...file.essays.flatMap((essay) => {
      const grade = essay.grade;
      const total = grade?.kind === "points" ? essayScore(grade.total, grade.max, words) : null;

      return [
        "",
        `### ${oneLine(essay.prompt)}`,
        ...(essay.context ? ["", essay.context.trim()] : []),
        ...(total ? ["", `**${words.scoreLabel}:** ${total}`] : []),
        ...(grade?.criteria ?? []).map(
          (criterion) => `- ${criterion.name}: ${oneLine(criterion.comment)}`,
        ),
        ...(grade?.nextStep ? ["", oneLine(grade.nextStep.text)] : []),
        ...(essay.yourText ? ["", `**${words.yourText}:**`, "", essay.yourText.trim()] : []),
      ];
    }),
  ];
}

function writeSpeaking({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  const estimate = file.speaking?.estimate;

  if (!estimate?.complete || estimate.low === null || estimate.high === null) {
    return [];
  }

  return [
    "",
    `## ${words.speakingHeading}`,
    "",
    `**${words.scoreLabel}:** ${words.count(estimate.low)}–${words.count(estimate.high)} / ${words.count(estimate.total)}`,
  ];
}

function writeAfter({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  const { mistakeCauses, plan } = file;

  // The most common cause first; the misses not sorted yet last.
  const causes = (mistakeCauses ?? [])
    .toSorted(
      (first, second) =>
        Number(first.cause === null) - Number(second.cause === null) || second.count - first.count,
    )
    .map((entry) => `- ${words.causes[entry.cause ?? "unsorted"]}: ${words.count(entry.count)}`);

  const planLines = plan
    ? [
        ...(plan.preparation
          ? [words.preparation(plan.preparation.before, plan.preparation.after)]
          : []),
        ...(plan.movedTopics.length > 0
          ? [`${words.movedTopics}: ${plan.movedTopics.join(", ")}`]
          : []),
        ...(plan.lessonsToSkip && plan.lessonsToSkip.lessons > 0
          ? [
              `${words.skipLessons(plan.lessonsToSkip.lessons)}: ${plan.lessonsToSkip.topics.join(", ")}`,
            ]
          : []),
      ]
    : [];

  return [
    ...(causes.length > 0 ? ["", `## ${words.byCause}`, "", ...causes] : []),
    ...(planLines.length > 0
      ? ["", `## ${words.planHeading}`, ...planLines.flatMap((line) => ["", line])]
      : []),
  ];
}

/**
 * A finished mock as a Markdown file a person can read in any text app and an AI tool can read as
 * it is: the score and how the exam scores first, then each subject and topic, then every question
 * to go over in full, and the rest one line each.
 */
export async function writeMockMarkdown({
  file,
  locale,
}: {
  file: MockExport;
  locale: string;
}): Promise<string> {
  const words = await loadExportWords(locale);
  const parts = { file, words };

  const lines = [
    ...writeSummary(parts),
    ...writeUnsure(parts),
    ...writeBreakdown(parts),
    ...writeQuestions(parts),
    ...writeTexts(parts),
    ...writeEssays(parts),
    ...writeSpeaking(parts),
    ...writeAfter(parts),
  ];

  return `${lines
    .join("\n")
    .replaceAll(/\n{3,}/gu, "\n\n")
    .trim()}\n`;
}
