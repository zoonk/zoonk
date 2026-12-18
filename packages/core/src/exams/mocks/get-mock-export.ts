import "server-only";
import { getItemMarking } from "../scoring/mock-points";
import { findOwnedMock } from "./_utils/owned-mock";
import { buildMockView } from "./get-mock";
import { type MockConditions, type MockView } from "./mock-contract";
import { type MockReviewEntry, type MockSectionView } from "./mock-view-contract";

type Text = {
  id: string;
  source: string | null;
  text: string | null;
  title: string | null;
  /** What a recording says, line by line. */
  transcript: { speaker: string; text: string }[] | null;
};

/** A true-or-false answer is saved as `true` or `false`; the file words it by the exam's labels. */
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
  /** The paper's sections when it has several, since each numbers its questions from 1. */
  sections: readonly MockSectionView[] | null;
}) {
  const marking = getItemMarking({ conditions, itemId: entry.itemId });
  // Points are the exam's own only when it marks in points; otherwise each question counts one.
  const marked = Boolean(conditions.marking);
  // A right answer that accepts several forms is saved as the learner gave it.
  const rightAnswer =
    entry.outcome === "right" ? (entry.learnerAnswer ?? entry.correctAnswer) : entry.correctAnswer;

  return {
    context: entry.context,
    explanation: entry.explanation,
    hasPicture: Boolean(entry.image ?? entry.visual ?? entry.set?.visual),
    notSure: entry.unsure,
    number: entry.number,
    options: entry.options,
    outcome: entry.outcome,
    part: marking.part,
    points: marked ? marking.points : null,
    question: entry.question,
    rightAnswer: readAnswer(entry, rightAnswer),
    seconds: entry.seconds,
    section: sections?.[entry.section]?.name ?? null,
    source: entry.citation && {
      publisher: entry.citation.publisher,
      title: entry.citation.title,
      url: entry.citation.url,
    },
    subject: entry.area,
    textId: entry.set?.id ?? null,
    topic: entry.topic,
    /** The share of a right answer's points a wrong one takes away, by this question's own rule. */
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

/** The score the notice converts to, when it has a table for it: its range, or one value. */
function toScaled(scale: MockView["scoreNotes"]["scale"]) {
  if (!scale || scale.score === null) {
    return null;
  }

  return {
    high: scale.range?.high ?? scale.score,
    low: scale.range?.low ?? scale.score,
    max: scale.max,
  };
}

function toResult(view: MockView) {
  const { result } = view;
  const hasWriting = Boolean(result?.points?.written?.length);

  return (
    result && {
      blank: result.blank,
      /** The whole exam's estimate, objective and written together, when the paper has both. */
      combined: hasWriting ? (view.scoreNotes.total ?? null) : null,
      estimate: result.irt && {
        high: result.irt.high,
        low: result.irt.low,
        scale: result.irt.scale,
      },
      net: result.net,
      notSure: result.calibration,
      points: result.points ?? null,
      previous: result.previous,
      right: result.correct,
      scaled: toScaled(view.scoreNotes.scale),
      total: result.total,
      unansweredAtTimeout: result.unansweredAtTimeout,
      verdict: view.verdict,
    }
  );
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
  const questionSections = view.sections.filter((section) => section.questions > 0);
  const sections = questionSections.length > 1 ? view.sections : null;

  return {
    ...toAfter(view),
    essays: view.essays.map((essay) => ({
      context: essay.context,
      grade: essay.grade,
      prompt: essay.question,
      yourText: essay.text,
    })),
    exam: { date: view.date, mockNumber: view.number, name: view.examName },
    questions: view.review.map((entry) => toQuestion({ conditions, entry, sections })),
    result: toResult(view),
    scoring: {
      method: view.scoring,
      note: view.scoringNote,
      trueFalseLabels: view.trueFalseLabels,
    },
    speaking: view.speaking && { estimate: view.speaking.estimate },
    subjects: (view.result?.areas ?? []).map((area) => ({
      estimate: area.score && { high: area.score.high, low: area.score.low },
      name: area.name,
      points: area.points ?? null,
      secondsPerQuestion: area.secondsPerQuestion,
    })),
    texts: listTexts(view.review),
  };
}

export type MockExport = ReturnType<typeof toExport>;

export type MockExportResult =
  | { file: MockExport; status: "ready" }
  | { status: "notFinished" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * What a finished mock's exported file says: every question the learner sat, graded, with the
 * score and what it's made of. Reading it writes nothing.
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
