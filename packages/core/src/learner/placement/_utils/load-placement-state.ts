import "server-only";
import { type Goal, type TransactionClient, db } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { readDatabaseFacts } from "../../../_utils/read-database-facts";
import { type ExamAreaColorKey } from "../../../exams/exam-area-colors";
import { type TrueFalseLabels } from "../../../library/exams/true-false-labels";
import { type GoalPlan, loadPlacementPlan } from "../../_utils/goal-skill-graph";
import { getAnswerTimeZone } from "../../_utils/owned-goal";
import { getRequestInstant } from "../../facts/request-instant";
import { loadWritingSkillIds } from "../../writing-skills";
import { type FocusTestView } from "../focus-test-contract";
import { type PlacementStatus } from "../placement-contract";
import { type PlacementItemCandidate } from "../placement-item-choice";
import { type AreaStart, type OwnLevel, getAreaStarts } from "../placement-steps";
import { type PlacementFacts, findPlacementQuestion } from "./find-placement-question";
import { getQuestionsOwedAt, isAskable } from "./focus-test-setup";
import { loadFocusTest } from "./load-focus-test";
import { loadAttemptState, readIdleCourse } from "./load-placement-attempt-state";
import { countPlacementAnswers } from "./placement-answers";
import { type PlacementAttemptView, type PlacementResult } from "./placement-attempt-record";
import { loadPlacementItems } from "./placement-bank-items";
import { loadCourseAnswers, loadEvidence, loadSeenPlacementItems } from "./placement-evidence";
import { loadGoalExam } from "./placement-goal-exam";
import { type PlacementQuestionView } from "./placement-items";
import { loadPlanBuild } from "./placement-plan-build";
import { readPlacementResult } from "./placement-result";
import { getStatus, loadQuestion } from "./placement-state-view";

export type PlacementState = {
  answered: number;
  attempt?: PlacementAttemptView | null;
  areas: (AreaStart & { colorKey: ExamAreaColorKey | null })[];
  /** False while the plan has no skills. */
  complete: boolean;
  /** An exam goal's placement is its Focus test; null for other goals. */
  focusTest: FocusTestView | null;
  knownSkillIds: string[];
  needsItems: string[];
  next: PlacementQuestionView | null;
  result?: PlacementResult | null;
  /** Resume at next rather than showing the start screen. */
  started: boolean;
  status: PlacementStatus;
  trueFalseLabels: TrueFalseLabels;
};

export type PlacementLoad = {
  /** What an exam goal's writes need beside the state; null for other goals. */
  focusTest: Awaited<ReturnType<typeof loadFocusTest>>;
  state: PlacementState;
};

export async function readPlacementDay(goal: Goal) {
  return getDateInTimeZone({
    date: await getRequestInstant(),
    timeZone: getAnswerTimeZone({ goal }),
  });
}

type PlacementRead = {
  ignoreAttempt?: boolean;
  goalId: string;
  /** A level the request gave; the one stored on the goal otherwise. */
  ownLevel?: OwnLevel | null;
  plan?: GoalPlan;
  today?: Date;
  userId: string;
  tx?: TransactionClient;
};

async function loadPlacementFacts({
  exam,
  goalId,
  requestedLevel,
  skillIds,
  tx,
  userId,
}: {
  exam: Awaited<ReturnType<typeof loadGoalExam>>;
  goalId: string;
  requestedLevel: OwnLevel | null | undefined;
  skillIds: string[];
  tx: TransactionClient;
  userId: string;
}) {
  const ownLevel = requestedLevel ?? exam.goalLevel;

  const [answersRead, build, bankItems] = await readDatabaseFacts(
    tx,
    () => loadEvidence({ sittingId: exam.test?.record?.sitting?.id ?? null, skillIds, tx, userId }),
    () =>
      loadPlanBuild({
        askedAt: getQuestionsOwedAt(exam.test),
        everySkill: exam.answeredOnly,
        focusAreas: exam.focusAreas,
        goalId,
        knownAreas: exam.knownAreas,
        ownLevel,
        tx,
      }),
    () =>
      loadPlacementItems({ bank: exam.bank, examBlueprintId: exam.examBlueprintId, skillIds, tx }),
  );

  const answeredItems = await loadSeenPlacementItems({
    itemIds: bankItems.map((item) => item.id),
    tx,
    userId,
  });

  const items: PlacementItemCandidate[] = bankItems.map((item) => ({
    ...item,
    seen: answeredItems.has(item.id),
  }));

  const sortsOptions = exam.test?.record?.sitting?.sortsOptions === true;
  return { ...answersRead, build, exam, items, ownLevel, sortsOptions };
}

/** Uses all answers, not only placement's. */
export async function loadPlacementWithSummary({
  goalId,
  ignoreAttempt = false,
  ownLevel: requestedLevel,
  plan: goalPlan,
  today,
  userId,
  tx = db,
}: PlacementRead): Promise<PlacementLoad> {
  const exam = await loadGoalExam(goalId, tx);
  const attempt = exam.placement?.attempt;

  if (attempt && !ignoreAttempt) {
    const attempts = await loadCourseAnswers(attempt.id, userId, tx);

    return loadAttemptState({
      attempt,
      attempts,
      trueFalseLabels: exam.trueFalseLabels,
      tx,
      viewerId: userId,
    });
  }

  if (!ignoreAttempt && exam.goalKind === "learn") {
    return readIdleCourse({
      goalId,
      placement: exam.placement,
      trueFalseLabels: exam.trueFalseLabels,
      tx,
    });
  }

  const livePlan = goalPlan ?? (await loadPlacementPlan(goalId, tx));
  const written = await loadWritingSkillIds(goalId, tx);
  const plan = { ...livePlan, skills: livePlan.skills.filter((skill) => !written.has(skill.id)) };
  const skillIds = plan.skills.map((skill) => skill.id);
  const facts = await loadPlacementFacts({ exam, goalId, requestedLevel, skillIds, tx, userId });

  const read = await loadLegacyPlacement({
    facts,
    plan,
    today:
      today ??
      getDateInTimeZone({
        date: new Date(),
        timeZone: getAnswerTimeZone({ goal: exam.test?.goal ?? null }),
      }),
    tx,
  });

  read.state.result = await readPlacementResult({ goalId, placement: facts.exam.placement, tx });
  return read;
}

async function loadLegacyPlacement({
  facts,
  plan,
  today,
  tx,
}: {
  facts: PlacementFacts & { sortsOptions: boolean };
  plan: GoalPlan;
  today: Date;
  tx: TransactionClient;
}): Promise<PlacementLoad> {
  const { attempts, build, evidence, exam, testEvidence } = facts;
  const { skills } = plan;

  const { complete, found, full, knownSkillIds, openSubjects, settled, statuses, turn, undecided } =
    findPlacementQuestion({ facts, plan, today });

  const askable = isAskable(turn);

  const next = askable
    ? await loadQuestion({
        itemId: found.item?.id,
        sortsOptions: facts.sortsOptions,
        tx,
        viewerId: facts.exam.bank.viewerId,
      })
    : null;

  const answered = countPlacementAnswers({ attempts, since: exam.goalCreatedAt });

  const focusTest = await loadFocusTest({
    answeredOnly: exam.answeredOnly,
    found: {
      asked: next !== null,
      nextSkillId: found.skillId,
      openSubjects,
      settled,
      waiting: found.waiting,
    },
    full,
    plan,
    testEvidence,
    turn,
    tx,
  });

  return {
    focusTest,
    state: {
      answered,
      areas: getAreaStarts({ skills, statuses }).map((area) => ({
        ...area,
        colorKey: area.area ? (turn?.setup.colorFor(area.area) ?? null) : null,
      })),
      attempt: null,
      complete,
      focusTest: focusTest?.view ?? null,
      knownSkillIds,
      needsItems: undecided
        .filter((skill) => !found.askableSkillIds.has(skill.id))
        .map((skill) => skill.id),
      next,
      result: null,
      started: turn ? (turn.progress.sitting?.answered ?? 0) > 0 : answered > 0,
      status: getStatus({
        buildFailed: build.failed,
        complete: settled,
        hasEvidence: evidence.length > 0,
        hasNext: next !== null,
        hasSkills: skills.length > 0 && !build.waitsForExam,
        sittingClosed: !askable,
        tested: Boolean(turn),
        waitsForQuestions: found.waiting,
      }),
      trueFalseLabels: exam.trueFalseLabels,
    },
  };
}

export async function loadPlacementState(input: PlacementRead): Promise<PlacementState> {
  const { state } = await loadPlacementWithSummary(input);
  return state;
}
