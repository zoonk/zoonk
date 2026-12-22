import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type ExamAreaColor } from "../../../exams/exam-area-colors";
import { loadPlanChangeView } from "../../../plans/_utils/owned-plan";
import { type GoalPlan } from "../../_utils/goal-skill-graph";
import { type FocusRow, type FocusTestView } from "../focus-test-contract";
import { type SubjectProgress } from "../focus-test-progress";
import { type SittingOffer, getOffer, isSittingOver } from "../focus-test-sitting";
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

type FocusTestLoad = {
  colorFor: ExamAreaColor;
  focusChoiceId: string | null;
  planId: string;
  plan: FocusPlan;
  sittingId: string | null;
  /** The open sitting asks nothing more. */
  sittingOver: boolean;
  /** The focus to propose now; null when none is due. */
  dueFocus: string[] | null;
  /** The sitting a start opens now. */
  offer: SittingOffer | null;
  rows: FocusRow[];
  subjects: readonly SubjectProgress[];
  summary: FocusTestSummaryRecord;
  view: FocusTestView;
};

type FocusTestRead = {
  answeredOnly: boolean;
  evidence: readonly PlacementEvidence[];
  found: {
    /** The state carries the question to ask now. */
    asked: boolean;
    /** The skill the engine would ask next, ready or still being written. */
    nextSkillId: string | null;
    /** Subjects quick questions can check that still have something to ask. */
    openSubjects: number;
    waiting: boolean;
  };
  plan: GoalPlan;
  tx: TransactionClient;
};

async function loadTurnFocusTest({
  answeredOnly,
  evidence,
  found,
  plan,
  turn,
  tx,
}: FocusTestRead & { turn: TestTurn }): Promise<FocusTestLoad> {
  const { progress, setup, subjectOf } = turn;
  const { goal, record } = setup;
  const settled = found.openSubjects === 0;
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
    beliefs: getPlacementBeliefs({ answeredOnly, evidence, skills: plan.skills }),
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
    record,
    suggested: rows.flatMap((row) => row.areas),
    tx,
  });

  const focusPlan = {
    ...facts,
    proposal: facts.waitingId ? await loadPlanChangeView(facts.waitingId, tx) : null,
  };

  const offer = getOffer({
    askable: !settled && (found.nextSkillId !== null || !wantsPlacementQuestions(goal)),
    openSubjects: found.openSubjects,
    progress,
  });

  const asking = {
    nextSubject: found.asked && found.nextSkillId ? subjectOf(found.nextSkillId) : null,
    settled,
    waiting: found.waiting,
  };

  return {
    colorFor: setup.colorFor,
    dueFocus: focusPlan.due,
    focusChoiceId: ownership.choiceId,
    offer,
    plan: focusPlan,
    planId: setup.plan.id,
    rows,
    sittingId: progress.sitting?.id ?? null,
    sittingOver: isSittingOver({ asking, progress }),
    subjects: progress.subjects,
    summary: toFocusTestSummary({
      hasResult,
      inputsKey: setup.inputsKey,
      offer,
      progress,
      rows,
      settled,
    }),
    view: toFocusTestView({
      asking,
      colorFor: setup.colorFor,
      hasResult,
      lessonsSkipped: plan.items.filter((item) => item.status === "testedOut").length,
      offer,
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
