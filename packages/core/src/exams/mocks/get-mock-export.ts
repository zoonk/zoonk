import "server-only";
import { getItemMarking } from "../scoring/mock-points";
import { findOwnedMock } from "./_utils/owned-mock";
import { buildMockView } from "./get-mock";
import { type MockConditions, type MockView } from "./mock-contract";
import { type MockReviewEntry } from "./mock-view-contract";

/** Bumped when a field changes meaning, so a reader comparing files across mocks can tell. */
const EXPORT_VERSION = 1;

type Text = {
  id: string;
  source: string | null;
  text: string | null;
  title: string | null;
  /** What a recording says, line by line. */
  transcript: { speaker: string; text: string }[] | null;
};

/** A true-or-false answer is saved as `true` or `false`; the file keeps it as a boolean. */
function readAnswer(entry: MockReviewEntry, answer: string | null): boolean | string | null {
  if (entry.format === "trueFalse" && (answer === "true" || answer === "false")) {
    return answer === "true";
  }

  return answer;
}

function toQuestion({
  conditions,
  entry,
  sections,
}: {
  conditions: MockConditions;
  entry: MockReviewEntry;
  sections: MockView["sections"];
}) {
  const marking = getItemMarking({ conditions, itemId: entry.itemId });
  // A right answer that accepts several forms is saved as the learner gave it.
  const rightAnswer =
    entry.outcome === "right" ? (entry.learnerAnswer ?? entry.correctAnswer) : entry.correctAnswer;

  return {
    context: entry.context,
    explanation: entry.explanation,
    format: entry.format,
    hasPicture: Boolean(entry.image ?? entry.visual ?? entry.set?.visual),
    notSure: entry.unsure,
    number: entry.number,
    options: entry.options,
    outcome: entry.outcome,
    part: marking.part,
    points: marking.points,
    question: entry.question,
    rightAnswer: readAnswer(entry, rightAnswer),
    seconds: entry.seconds,
    section: sections[entry.section]?.name ?? null,
    source: entry.citation && {
      publisher: entry.citation.publisher,
      text: entry.citation.text,
      title: entry.citation.title,
      url: entry.citation.url,
    },
    subject: entry.area,
    textId: entry.set?.id ?? null,
    topic: entry.topic,
    wrongPenalty: marking.wrongPenalty,
    yourAnswer: readAnswer(entry, entry.learnerAnswer),
  };
}

function listTexts(review: readonly MockReviewEntry[]): Text[] {
  const texts = new Map<string, Text>();

  for (const { set } of review) {
    if (set && !texts.has(set.id)) {
      texts.set(set.id, {
        id: set.id,
        source: set.source,
        text: set.text,
        title: set.title,
        transcript: set.listening?.transcript ?? null,
      });
    }
  }

  return [...texts.values()];
}

function toExam(view: MockView) {
  return {
    date: view.date,
    day: view.day,
    fullLength: view.fullLength,
    minutes: view.minutes,
    minutesUsed: view.result?.minutesUsed ?? null,
    mockNumber: view.number,
    name: view.examName,
    partsLeftOut: view.leftOut,
    questions: view.questions,
    sections: view.sections.map((section) => ({
      essays: section.essays,
      minutes: section.minutes,
      name: section.name,
      questions: section.questions,
    })),
  };
}

function toScoring({ conditions, view }: { conditions: MockConditions; view: MockView }) {
  return {
    method: view.scoring,
    note: view.scoringNote,
    partialCredit: conditions.partialCredit,
    parts: conditions.marking?.parts ?? [],
    passMarks: view.passMarks,
    scale: view.scoreNotes.scale ?? null,
    totalMinimum: conditions.marking?.totalMinimum ?? null,
    trueFalseLabels: view.trueFalseLabels,
    wrongPenalty: conditions.wrongPenalty,
  };
}

/** How many questions went each way: a partly right one counts once, whatever share it earned. */
function countOutcomes(review: readonly MockReviewEntry[]) {
  const count = (outcome: MockReviewEntry["outcome"]) =>
    review.filter((entry) => entry.outcome === outcome).length;

  return {
    blank: count("blank"),
    partlyRight: count("partial"),
    right: count("right"),
    wrong: count("wrong"),
  };
}

function toResult(view: MockView) {
  const { result } = view;

  return (
    result && {
      ...countOutcomes(view.review),
      easyQuestionsMissed: result.coherence?.easyWrong ?? null,
      estimate: result.irt && {
        high: result.irt.high,
        low: result.irt.low,
        scale: result.irt.scale,
        score: result.irt.score,
      },
      net: result.net,
      notSure: result.calibration,
      points: result.points ?? null,
      previous: result.previous,
      total: result.total,
      unansweredAtTimeout: result.unansweredAtTimeout,
      verdict: view.verdict,
    }
  );
}

function toBreakdown(result: MockView["result"]) {
  return {
    subjects: (result?.areas ?? []).map((area) => ({
      estimate: area.score && { high: area.score.high, low: area.score.low },
      name: area.name,
      points: area.points ?? null,
      right: area.correct,
      secondsPerQuestion: area.secondsPerQuestion,
      targetSecondsPerQuestion: area.targetSecondsPerQuestion,
      total: area.total,
    })),
    topics: (result?.topics ?? []).map((topic) => ({
      name: topic.name,
      points: topic.points ?? null,
      right: topic.correct,
      subject: topic.area,
      total: topic.total,
    })),
  };
}

/** What settling records: null until the mock settles. */
function toAfter(view: MockView) {
  if (view.settling) {
    return { mistakeCauses: null, plan: null };
  }

  return {
    mistakeCauses: view.mistakes,
    plan: {
      lessonsToSkip: view.adapt?.skip ?? null,
      movedTopics: view.result?.movedTopics ?? [],
      preparation: view.result?.preparation ?? null,
    },
  };
}

function toExport({ conditions, view }: { conditions: MockConditions; view: MockView }) {
  return {
    ...toAfter(view),
    ...toBreakdown(view.result),
    essays: view.essays.map((essay) => ({
      context: essay.context,
      grade: essay.grade,
      notSure: essay.unsure,
      prompt: essay.question,
      status: essay.status,
      subject: essay.area,
      yourText: essay.text,
    })),
    exam: toExam(view),
    questions: view.review.map((entry) =>
      toQuestion({ conditions, entry, sections: view.sections }),
    ),
    result: toResult(view),
    scoring: toScoring({ conditions, view }),
    speaking: view.speaking,
    texts: listTexts(view.review),
    version: EXPORT_VERSION,
  };
}

export type MockExport = ReturnType<typeof toExport>;

export type MockExportResult =
  | { file: MockExport; status: "ready" }
  | { status: "notFinished" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * A finished mock as one file the learner can hand to their own tools: every question they sat,
 * graded, with the score and what it's made of. Reading it writes nothing.
 */
export async function getMockExport(blockId: string): Promise<MockExportResult> {
  const found = await findOwnedMock(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { mock } = found.owned;

  if (!mock) {
    return { status: "notFound" };
  }

  const view = await buildMockView({ blockId, mock, owned: found.owned });

  if (view.status !== "finished" || !view.result) {
    return { status: "notFinished" };
  }

  return { file: toExport({ conditions: mock.conditions, view }), status: "ready" };
}
