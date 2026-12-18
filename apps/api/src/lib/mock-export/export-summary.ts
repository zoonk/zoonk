import { type MockExport } from "@zoonk/core/exams/mocks/get-mock-export";
import { oneLine, sharedPenalty } from "./export-questions";
import { type ExportWords } from "./export-words";

type Result = NonNullable<MockExport["result"]>;
type Question = MockExport["questions"][number];
type Outcome = Question["outcome"];

const PERCENT = 100;

function countBy(questions: readonly Question[]): Record<Outcome, number> & { unsure: number } {
  const count = (outcome: Outcome) => questions.filter((entry) => entry.outcome === outcome).length;

  return {
    blank: count("blank"),
    partial: count("partial"),
    right: count("right"),
    unsure: questions.filter((entry) => entry.notSure).length,
    wrong: count("wrong"),
  };
}

/** Null on a paper with only writing: its parts' estimates stand for the score. */
function scoreLine({ result, words }: { result: Result; words: ExportWords }): string | null {
  if (result.estimate) {
    const { high, low, scale } = result.estimate;
    return words.estimate(low, high, scale.min, scale.max);
  }

  // A paper with writing scores as one exam, converted where the notice has a table for it.
  const whole = result.combined ? (result.scaled ?? result.combined) : null;

  if (whole) {
    return words.estimatedOf(whole.low, whole.high, whole.max);
  }

  if (result.points) {
    return result.points.asked > 0 ? words.points(result.points.earned, result.points.asked) : null;
  }

  return result.net
    ? words.of(result.net.net, result.net.max)
    : words.of(result.right, result.total);
}

/**
 * The last mock's measure only where it's in the headline's unit, as the result screen shows it:
 * net answers beside a net score, or an estimate beside an estimate. Elsewhere it's a share.
 */
function comparablePrevious(result: Result): number | null {
  const sameUnit = !result.points && (result.net !== null || result.estimate !== null);
  return sameUnit ? result.previous : null;
}

function ruleLines({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  const { result, scoring } = file;
  const penalty = sharedPenalty(file.questions);

  return [
    scoring.note,
    result?.estimate ? words.estimateRule : null,
    penalty === null ? null : words.penaltyRule(penalty),
    scoring.method !== "net" && (result?.blank ?? 0) > 0 && !result?.estimate
      ? words.blankRule
      : null,
  ].filter((line): line is string => Boolean(line));
}

function partLines({ result, words }: { result: Result; words: ExportWords }): string[] {
  const parts = result.points?.parts ?? [];

  const lines = parts.flatMap((part) => {
    const minimum =
      part.minimum?.unit === "percent"
        ? (part.minimum.value / PERCENT) * part.asked
        : (part.minimum?.value ?? null);

    return minimum === null
      ? [`- ${part.name}: ${words.points(part.earned, part.asked)}`]
      : [`- ${part.name}: ${words.minimum(part.earned, part.asked, minimum, part.met ?? null)}`];
  });

  const written = (result.points?.written ?? []).flatMap((part) =>
    part.range && part.max !== null
      ? [`- ${part.name}: ${words.writtenRange(part.range.low, part.range.high, part.max)}`]
      : [],
  );

  const all = [...lines, ...written];

  return all.length > 0 ? ["", `## ${words.partsHeading}`, "", ...all] : [];
}

/** The score, how the exam scores, and what stood out, at the top of the file. */
export function writeSummary({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  const { exam, questions, result } = file;
  const title = [words.mockTitle(exam.mockNumber), exam.name].filter(Boolean).join(" · ");

  if (!result) {
    return [`# ${title}`, "", words.date(exam.date)];
  }

  const score = scoreLine({ result, words });
  const previous = comparablePrevious(result);

  const objective =
    result.combined && result.points && result.points.asked > 0 ? result.points : null;

  const scaled = !result.combined && !result.estimate ? result.scaled : null;

  const scoreFacts = [
    objective ? words.objectivePart(objective.earned, objective.asked) : null,
    scaled ? words.scaledScore(words.estimatedOf(scaled.low, scaled.high, scaled.max)) : null,
  ].filter((line): line is string => Boolean(line));

  const verdict = [
    result.verdict?.strongest ? words.strongest(result.verdict.strongest) : null,
    result.verdict?.weakest ? words.workOn(result.verdict.weakest) : null,
  ].filter((line): line is string => Boolean(line));

  return [
    `# ${title}`,
    "",
    words.date(exam.date),
    ...(score ? ["", `**${words.scoreLabel}:** ${score}`] : []),
    ...scoreFacts.flatMap((line) => ["", line]),
    "",
    words.unsureSplit(countBy(questions)),
    ...ruleLines({ file, words }).flatMap((line) => ["", line]),
    ...(previous === null ? [] : ["", words.lastMock(previous)]),
    ...(result.unansweredAtTimeout > 0
      ? ["", words.leftAtTimeout(result.unansweredAtTimeout)]
      : []),
    ...verdict.flatMap((line) => ["", line]),
    ...partLines({ result, words }),
  ];
}

/** The answers the learner marked as unsure: how they went, and on a penalty exam what they cost. */
export function writeUnsure({ file, words }: { file: MockExport; words: ExportWords }): string[] {
  const unsure = file.questions.filter((question) => question.notSure);

  if (unsure.length === 0) {
    return [];
  }

  const calibration = file.result?.notSure ?? null;

  return [
    "",
    `## ${words.notSure(unsure.length)}`,
    "",
    words.unsureSplit(countBy(unsure)),
    ...(calibration
      ? ["", words.sureRight(calibration.sure.right, calibration.sure.answered)]
      : []),
    ...(calibration && calibration.blankingGain !== 0
      ? ["", words.unsureBlanking(calibration.blankingGain)]
      : []),
  ];
}

function row(cells: readonly string[]): string {
  return `| ${cells.join(" | ")} |`;
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  return [row(header), row(header.map(() => "---")), ...rows.map((cells) => row(cells))];
}

function subjectScore(subject: MockExport["subjects"][number], words: ExportWords): string {
  if (subject.estimate) {
    return `${words.count(subject.estimate.low)}–${words.count(subject.estimate.high)}`;
  }

  return subject.points ? words.of(subject.points.earned, subject.points.asked) : "";
}

/** Each subject and each topic, counted from the questions, so every row adds up. */
export function writeBreakdown({
  file,
  words,
}: {
  file: MockExport;
  words: ExportWords;
}): string[] {
  const { columns } = words;
  const bySubject = Map.groupBy(file.questions, (question) => question.subject ?? "");

  // One topic name can belong to two subjects, so a topic's row is its subject's too.
  const byTopic = Map.groupBy(
    file.questions.filter((question) => question.topic),
    (question) => JSON.stringify([question.subject, question.topic]),
  );

  const scored = file.subjects.some((subject) => subject.estimate ?? subject.points);
  const partly = file.questions.some((question) => question.outcome === "partial");

  const tallies = (counts: ReturnType<typeof countBy>) =>
    [counts.right, counts.wrong, ...(partly ? [counts.partial] : []), counts.blank].map((value) =>
      words.count(value),
    );

  const tallyColumns = [
    columns.right,
    columns.wrong,
    ...(partly ? [columns.partial] : []),
    columns.blank,
  ];

  const subjectRows = file.subjects.map((subject) => {
    const counts = countBy(bySubject.get(subject.name) ?? []);

    return [
      oneLine(subject.name),
      ...tallies(counts),
      words.count(counts.unsure),
      words.count(Math.round(subject.secondsPerQuestion)),
      ...(scored ? [subjectScore(subject, words)] : []),
    ];
  });

  const topicRows = [...byTopic.values()]
    .map((entries) => ({ counts: countBy(entries), entries }))
    .toSorted(
      (first, second) =>
        first.counts.right / first.entries.length - second.counts.right / second.entries.length,
    )
    .map(({ counts, entries }) => [
      oneLine(entries[0]?.topic ?? ""),
      oneLine(entries[0]?.subject ?? ""),
      ...tallies(counts),
      words.count(entries.length),
    ]);

  return [
    ...(subjectRows.length > 1
      ? [
          "",
          `## ${words.bySubject}`,
          "",
          ...table(
            [
              columns.subject,
              ...tallyColumns,
              columns.unsure,
              columns.seconds,
              ...(scored ? [columns.score] : []),
            ],
            subjectRows,
          ),
        ]
      : []),
    ...(topicRows.length > 0
      ? [
          "",
          `## ${words.byTopic}`,
          "",
          ...table([columns.topic, columns.subject, ...tallyColumns, columns.questions], topicRows),
        ]
      : []),
  ];
}
