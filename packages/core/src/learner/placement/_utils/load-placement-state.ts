import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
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
import { listKnownSkillIds } from "../placement-known";
import {
  type AreaStart,
  type OwnLevel,
  type PhaseStart,
  getAreaStarts,
  getPhaseStarts,
  getUndecidedSkills,
  isPlacementSettled,
} from "../placement-steps";
import { countOpenSubjects, getTestStart, isAskable, startTestTurn } from "./focus-test-setup";
import { loadFocusTest } from "./load-focus-test";
import { loadAttemptState, readIdleCourse } from "./load-placement-attempt-state";
import { findNextQuestion } from "./next-placement-skill";
import { countPlacementAnswers } from "./placement-answers";
import { type PlacementAttemptView, type PlacementResult } from "./placement-attempt-record";
import { loadPlacementItems } from "./placement-bank-items";
import { loadCourseAnswers, loadEvidence, loadSeenPlacementItems } from "./placement-evidence";
import { loadGoalExam } from "./placement-goal-exam";
import { type PlacementQuestionView } from "./placement-items";
import { loadPlanBuild } from "./placement-plan-build";
import { readPlacementResult } from "./placement-result";
import { getStatus, loadQuestion } from "./placement-state-view";
import { readStatuses } from "./placement-statuses";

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
  phases: PhaseStart[];
  result?: PlacementResult | null;
  /** Resume at next rather than showing the start screen. */
  started: boolean;
  status: PlacementStatus;
  trueFalseLabels: TrueFalseLabels;
};

export type PlacementLoad = {
  firstQuestionReady?: boolean;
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
  checkReadiness?: boolean;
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
    () =>
      loadEvidence({
        attemptId: exam.placement?.attempt?.id,
        sittingId: exam.test?.record?.sitting?.id ?? null,
        skillIds,
        tx,
        userId,
      }),
    () =>
      loadPlanBuild({
        askedAt: getTestStart(exam.test),
        everySkill: exam.answeredOnly,
        focusAreas: exam.focusAreas,
        goalId,
        knownAreas: exam.knownAreas,
        ownLevel,
        tx,
      }),
    () => loadPlacementItems({ examBlueprintId: exam.examBlueprintId, skillIds, tx }),
  );

  const answeredItems = await loadSeenPlacementItems({
    itemIds: bankItems.map((item) => item.id),
    tx,
    userId,
  });

  const items: PlacementItemCandidate[] = bankItems.map((item) => ({
    ...item,
    seen: answersRead.seenItemIds.has(item.id) || answeredItems.has(item.id),
  }));

  const sortsOptions = exam.test?.record?.sitting?.sortsOptions === true;
  return { ...answersRead, build, exam, items, ownLevel, sortsOptions };
}

type PlacementFacts = Awaited<ReturnType<typeof loadPlacementFacts>>;

/** Uses all answers, not only placement's. */
export async function loadPlacementWithSummary({
  goalId,
  checkReadiness = false,
  ignoreAttempt = false,
  ownLevel: requestedLevel,
  plan: goalPlan,
  today,
  userId,
  tx = prisma,
}: PlacementRead): Promise<PlacementLoad> {
  const exam = await loadGoalExam(goalId, tx);
  const attempt = exam.placement?.attempt;

  if (attempt && !ignoreAttempt) {
    const attempts = await loadCourseAnswers(attempt.id, userId, tx);

    return loadAttemptState({ attempt, attempts, trueFalseLabels: exam.trueFalseLabels, tx });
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
    checkReadiness,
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

async function checkFirstFocusQuestion({
  itemId,
  tx,
}: {
  itemId: string | undefined;
  tx: TransactionClient;
}): Promise<boolean> {
  return (await loadQuestion({ itemId, sortsOptions: true, tx })) !== null;
}

async function loadLegacyPlacement({
  checkReadiness,
  facts,
  plan,
  today,
  tx,
}: {
  checkReadiness: boolean;
  facts: PlacementFacts;
  plan: GoalPlan;
  today: Date;
  tx: TransactionClient;
}): Promise<PlacementLoad> {
  const skills = plan.skills;
  const skillIds = skills.map((skill) => skill.id);

  const {
    attempts,
    build,
    evidence,
    exam,
    items,
    ownLevel,
    confirmationAnswers,
    sittingOutcomes,
    testSkills,
  } = facts;

  const { answeredOnly, focusAreas, knownAreas, quickFormat } = exam;

  const turn = exam.test
    ? startTestTurn({ setup: exam.test, sittingOutcomes, skills, testSkills })
    : null;

  const askable = isAskable(turn);

  const { questionStatuses, questions, statuses } = readStatuses({
    answeredOnly,
    answers: confirmationAnswers,
    evidence,
    items,
    knownAreas,
    ownLevel,
    skills,
    testSkills,
    today,
    turn,
  });

  const complete = isPlacementSettled({ answeredOnly, skills, statuses });
  const undecided = getUndecidedSkills({ answeredOnly, skills, statuses: questionStatuses });
  const openSubjects = turn ? countOpenSubjects({ turn, undecided }) : 0;
  const settled = turn ? openSubjects === 0 : complete;

  const found = findNextQuestion({
    choice: {
      answeredOnly,
      areaOrder: turn?.areaOrder,
      areaShares: exam.areaShares,
      evidence,
      focusAreas,
      ownLevel,
      skills: turn?.skills ?? skills,
      statuses: questionStatuses,
    },
    firstSitting: turn?.progress.sitting?.kind === "first",
    items: questions,
    preparingSkillIds: build.preparingSkillIds,
    quickFormat,
    waitsForExam: build.waitsForExam,
  });

  const next = askable
    ? await loadQuestion({ itemId: found.item?.id, sortsOptions: facts.sortsOptions, tx })
    : null;

  const firstQuestionReady =
    checkReadiness && (await checkFirstFocusQuestion({ itemId: found.item?.id, tx }));

  const answered = countPlacementAnswers({ attempts, since: exam.goalCreatedAt });

  const focusTest = await loadFocusTest({
    answeredOnly,
    evidence,
    found: {
      asked: next !== null,
      nextSkillId: found.skillId,
      openSubjects,
      waiting: found.waiting,
    },
    plan,
    turn,
    tx,
  });

  return {
    firstQuestionReady,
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
      knownSkillIds: listKnownSkillIds({ answers: confirmationAnswers, evidence, skillIds }),
      needsItems: undecided
        .filter((skill) => !found.askableSkillIds.has(skill.id))
        .map((skill) => skill.id),
      next,
      phases: getPhaseStarts({ skills, statuses }),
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
