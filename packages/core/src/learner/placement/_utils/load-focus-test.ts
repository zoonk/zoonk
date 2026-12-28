import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type ExamAreaColor } from "../../../exams/exam-area-colors";
import { loadPlanChangeView } from "../../../plans/_utils/owned-plan";
import { type GoalPlan } from "../../_utils/goal-skill-graph";
import { type FocusRow, type FocusTestView } from "../focus-test-contract";
import { type SubjectProgress } from "../focus-test-progress";
import { type SittingOffer, isSittingOver, listOffers } from "../focus-test-sitting";
import { type FocusTestSummaryRecord, wantsPlacementQuestions } from "../focus-test-state";
import {
  type FocusPlan,
  listFocusRows,
  toFocusTestSummary,
  toFocusTestView,
} from "../focus-test-view";
import { type PlacementEvidence, getPlacementBeliefs } from "../placement-beliefs";
import { loadFocusOwnership, loadFocusProposalFacts } from "./focus-proposal-facts";
import { type TestTurn } from "./focus-test-setup";
import { type readFullTest } from "./full-focus-test";

type FocusTestLoad = {
  /** Questions the open full test still takes an answer to. */
  answerableItemIds: string[];
  colorFor: ExamAreaColor;
  focusChoiceId: string | null;
  planId: string;
  plan: FocusPlan;
  sittingId: string | null;
  /** The open sitting asks nothing more. */
  sittingOver: boolean;
  /** The focus to propose now; null when none is due. */
  dueFocus: string[] | null;
  /** The sittings a start can open now, the one it opens unasked first. */
  offers: SittingOffer[];
  /** The topics the open full test showed, whose lessons its end leaves out. */
  shownSkillIds: string[];
  /** Topics a full test started now would ask that have no questions yet. */
  unwrittenSkillIds: () => string[];
  rows: FocusRow[];
  subjects: readonly SubjectProgress[];
  summary: FocusTestSummaryRecord;
  view: FocusTestView;
};

type FocusTestRead = {
  answeredOnly: boolean;
  found: {
    /** The state carries the question to ask now. */
    asked: boolean;
    /** The skill the engine would ask next, ready or still being written. */
    nextSkillId: string | null;
    /** Subjects quick questions can check that still have something to ask. */
    openSubjects: number;
    /** The open test, or the quick one with none open, has nothing left to ask. */
    settled: boolean;
    waiting: boolean;
  };
  full: ReturnType<typeof readFullTest> | null;
  plan: GoalPlan;
  /** Practice stays out, so the suggestion follows from the answers its page shows. */
  testEvidence: readonly PlacementEvidence[];
  tx: TransactionClient;
};

function countSkippedLessons({ items }: GoalPlan): number {
  return items
    .filter((item) => item.status === "testedOut" && item.skillIds.length > 0)
    .reduce((sum, item) => sum + item.lessonCount, 0);
}

async function loadTurnFocusTest({
  answeredOnly,
  found,
  full,
  plan,
  testEvidence,
  turn,
  tx,
}: FocusTestRead & { turn: TestTurn }): Promise<FocusTestLoad> {
  const { progress, setup, subjectOf } = turn;
  const { goal, record } = setup;
  const { settled } = found;
  // Answers from other goals are a result only once they leave this goal's test nothing to ask.
  const hasResult =
    progress.answers > 0 || (settled && progress.subjects.some((subject) => subject.asked > 0));

  const ownership = await loadFocusOwnership({
    focusAreas: setup.plan.focusAreas,
    planId: setup.plan.id,
    record,
    tx,
  });

  const rows = listFocusRows({
    beliefs: getPlacementBeliefs({ answeredOnly, evidence: testEvidence, skills: plan.skills }),
    incumbentAreas: ownership.handPicked ? [] : setup.plan.focusAreas,
    skillsOf: (subject) =>
      plan.skills.filter((skill) => subjectOf(skill.id) === subject.key).map((skill) => skill.id),
    subjects: progress.subjects,
  });

  const facts = await loadFocusProposalFacts({
    asks: hasResult && rows.length > 0,
    goal,
    ownership,
    plan: setup.plan,
    suggested: rows.flatMap((row) => row.areas),
    tx,
  });

  const focusPlan = {
    ...facts,
    proposal: facts.waitingId ? await loadPlanChangeView(facts.waitingId, tx) : null,
  };

  const offers = listOffers({
    canAsk: !settled && (found.nextSkillId !== null || !wantsPlacementQuestions(goal)),
    fullQuestions: full?.questions ?? 0,
    openSubjects: found.openSubjects,
    progress,
  });

  const asking = {
    nextSubject: found.asked && found.nextSkillId ? subjectOf(found.nextSkillId) : null,
    settled,
    waiting: found.waiting,
  };

  return {
    answerableItemIds: full?.answerableItemIds ?? [],
    colorFor: setup.colorFor,
    dueFocus: focusPlan.due,
    focusChoiceId: ownership.choiceId,
    offers,
    plan: focusPlan,
    planId: setup.plan.id,
    rows,
    shownSkillIds: full?.shownSkillIds ?? [],
    sittingId: progress.sitting?.id ?? null,
    sittingOver: isSittingOver({ asking, progress }),
    subjects: progress.subjects,
    summary: toFocusTestSummary({
      hasResult,
      inputsKey: setup.inputsKey,
      offers,
      progress,
      settled,
    }),
    unwrittenSkillIds: () => full?.unwrittenSkillIds() ?? [],
    view: toFocusTestView({
      asking,
      colorFor: setup.colorFor,
      hasResult,
      lessonsSkipped: countSkippedLessons(plan),
      offers,
      plan: focusPlan,
      progress,
      rows,
    }),
  };
}

/** Null for a goal with no Focus test. */
export async function loadFocusTest({
  turn,
  ...read
}: FocusTestRead & { turn: TestTurn | null }): Promise<FocusTestLoad | null> {
  return turn ? loadTurnFocusTest({ ...read, turn }) : null;
}
