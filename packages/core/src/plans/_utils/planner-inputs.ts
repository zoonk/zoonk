import "server-only";
import { type CourseLevel, type Goal, type GoalKind, prisma } from "@zoonk/db";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import { isWeeklyCall } from "../../checkpoints/_utils/weekly-call";
import { getUsageRule } from "../../entitlements/limits";
import { type ExamPicks } from "../../exams/choices/exam-choices";
import { readGoalLanguageFocus } from "../../language/aims/language-focus";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import {
  CHECKPOINT_CALL_BLOCK_MINUTES,
  getCheckpointMinutes,
  getUnitCallMinutes,
} from "../../language/conversations/conversation-rules";
import { loadCurrentLanguageLevel } from "../../language/levels/current-language-level";
import { loadSkillEvidence } from "../../learner/_utils/load-skill-claims";
import { listClaimed } from "../../learner/_utils/skill-claims";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { loadSkillSurvivors } from "../../learner/_utils/update-learner-skill";
import { getOwnLevel } from "../../learner/placement/placement-contract";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { type BuildPlanInput } from "../planner/build-plan";
import { WEEKLY_CHECKPOINT_MINUTES } from "../planner/plan-days";
import {
  type DifficultyBias,
  type PlanGraph,
  type PlanSettings,
  type PlanState,
} from "../planner/plan-state";
import { type MockMiss, type SkillReadiness } from "../planner/skill-order";
import { getLevelFloor } from "./level-bands";
import { loadPlanMockMisses } from "./mock-misses";
import { loadExamFacts } from "./planner-exam-facts";
import { loadGoalPlannerLessons } from "./planner-lessons";
import { loadWritingIfScheduled } from "./planner-writing";
import { loadStrongAreas } from "./strong-areas";
import { findWrittenStartLessonId } from "./written-start";

export async function resolveMergedSkills(graph: PlanGraph): Promise<PlanGraph> {
  const survivorOf = await loadSkillSurvivors(graph.skills.map((skill) => skill.skillId));
  const skills = graph.skills.map((skill) => ({ ...skill, skillId: survivorOf(skill.skillId) }));

  return {
    ...graph,
    skills: skills
      .filter(
        (skill, index) => skills.findIndex((other) => other.skillId === skill.skillId) === index,
      )
      .map(({ outlined: _outlined, ...skill }) => ({
        ...skill,
        ...(skills
          .filter((other) => other.skillId === skill.skillId)
          .every((other) => other.outlined === true)
          ? { outlined: true }
          : {}),
      })),
  };
}

type SkillBands = { bands: Map<string, CourseLevel>; spokenSkillIds?: Set<string> };

async function loadSkillBands({
  languageFocus,
  skillIds,
}: {
  languageFocus: LanguageFocus;
  skillIds: string[];
}): Promise<SkillBands> {
  const skills = await prisma.skill.findMany({
    orderBy: { id: "asc" },
    select: { id: true, level: true, mainMode: true },
    where: { id: { in: skillIds } },
  });

  const bands = new Map(
    skills.flatMap((skill) => (skill.level ? [[skill.id, skill.level] as const] : [])),
  );

  const spoken = skills.filter((skill) => skill.mainMode === "spokenInteraction");

  // Absent rather than empty, so a plan nothing reorders keeps the inputs key it was saved with.
  return languageFocus === "conversation" && spoken.length > 0
    ? { bands, spokenSkillIds: new Set(spoken.map((skill) => skill.id)) }
    : { bands };
}

async function loadReadiness({
  skillIds,
  targetDate,
  userId,
}: {
  skillIds: string[];
  targetDate: Date | null;
  userId: string;
}): Promise<Map<string, SkillReadiness>> {
  if (!targetDate) {
    return new Map();
  }

  const rows = await prisma.learnerSkill.findMany({
    orderBy: { skillId: "asc" },
    where: { skillId: { in: skillIds }, userId },
  });

  return new Map(
    rows.map((row) => {
      const status = toSkillStatus({ learnerSkill: row, now: targetDate });

      return [
        row.skillId,
        {
          reps: row.reps,
          retrievabilityAtTarget: status.retrievability,
          stability: row.stability,
          state: status.state,
        },
      ];
    }),
  );
}

const PLANNED_CALL_BUDGET_SHARE = 0.6;

async function loadCallPlan({
  goal,
  languageFocus,
  userId,
}: Parameters<typeof isWeeklyCall>[0] & { goal: Pick<Goal, "id">; languageFocus: LanguageFocus }) {
  const { targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage || languageFocus !== "conversation") {
    return { weeklyCall: await isWeeklyCall({ goal, userId }) };
  }

  const [plus, level, goals] = await Promise.all([
    arePhaseChallengesRequired({ goalKind: goal.kind, userId }),
    getSpeakingLevel({ goal, targetLanguage, userId }),
    prisma.goal.findMany({
      select: { details: true, kind: true },
      where: {
        id: { not: goal.id },
        kind: "language",
        status: "active",
        targetLanguage: { not: null },
        userId,
      },
    }),
  ]);

  const activeGoals =
    1 + goals.filter((other) => readGoalLanguageFocus(other) === "conversation").length;

  const monthlySeconds = getUsageRule({ kind: "conversation", tier: "plus" }).rolling30Days ?? 0;

  return {
    unitCalls: {
      activeGoals,
      budgetMinutes: Math.floor(((monthlySeconds / 60) * PLANNED_CALL_BUDGET_SHARE) / activeGoals),
      chapterMinutes: getUnitCallMinutes(level),
      checkpointMinutes: getCheckpointMinutes(level),
      plus,
    },
    weeklyCall: plus && level !== "A1",
  };
}

export async function loadPlannerInputs({
  difficultyBias,
  examPicks,
  goal,
  graph,
  languageFocus,
  mockReplan,
  now,
  path = false,
  skippedAreas,
  targetDate,
  userId,
}: {
  difficultyBias: DifficultyBias;
  examPicks?: ExamPicks;
  goal: Pick<
    Goal,
    | "details"
    | "examBlueprintId"
    | "id"
    | "kind"
    | "language"
    | "planRevealedAt"
    | "primaryCourseId"
    | "targetLanguage"
  >;
  graph: PlanGraph;
  languageFocus: LanguageFocus;
  mockReplan: PlanSettings["mockReplan"];
  now: Date;
  path?: boolean;
  skippedAreas: readonly string[];
  targetDate: Date | null;
  userId: string;
}) {
  const skillIds = graph.skills.map((skill) => skill.skillId);
  const isExam = goal.kind === "exam";
  const readinessAt = path ? now : targetDate;

  const examFactsRead = Promise.resolve(
    loadExamFacts({
      goal,
      graph: { ...graph, skills: graph.skills.filter((skill) => !skill.extra) },
      picks: examPicks,
    }),
  );

  const [
    lessons,
    prerequisites,
    readiness,
    exam,
    evidence,
    { bands, spokenSkillIds },
    startLessonId,
    currentLanguageLevel,
    mockMisses,
    { unitCalls, weeklyCall },
  ] = await Promise.all([
    loadGoalPlannerLessons({ goal, graph, userId }),
    loadSkillPrerequisites(skillIds),
    loadReadiness({ skillIds, targetDate: isExam ? readinessAt : null, userId }),
    examFactsRead,
    examFactsRead.then(({ writtenSkillIds }) =>
      loadSkillEvidence({
        goalId: goal.id,
        skillIds,
        userId,
        writingFact: { examBlueprintId: goal.examBlueprintId, skillIds: new Set(writtenSkillIds) },
      }),
    ),
    isExam
      ? ({ bands: new Map() } satisfies SkillBands as SkillBands)
      : loadSkillBands({
          languageFocus: goal.kind === "language" ? languageFocus : "balanced",
          skillIds,
        }),
    findWrittenStartLessonId(goal),
    loadCurrentLanguageLevel({ ...goal, userId }, { forPlanning: true }),
    isExam ? loadPlanMockMisses({ goalId: goal.id, mockReplan, now }) : new Map<string, MockMiss>(),
    path
      ? { unitCalls: undefined, weeklyCall: false }
      : loadCallPlan({ goal, languageFocus, userId }),
  ]);

  const { writingNotice, writtenSkillIds, ...examFacts } = exam;

  const writing = await loadWritingIfScheduled({
    goal,
    graph,
    path,
    skippedAreas,
    userId,
    writingNotice,
    writtenSkillIds,
  });

  const { answeredWrong, claims, known: knownSkillIds } = evidence;
  const missedSkillIds = listClaimed({ claim: "gap", claims });

  const unprovenWrittenSkillIds = (writtenSkillIds ?? []).filter(
    (id) => claims.get(id) !== "confirmed" && claims.get(id) !== "toConfirm",
  );

  const strongAreas =
    difficultyBias === "harder"
      ? await loadStrongAreas({ graph, lessons, userId })
      : new Set<string>();

  return {
    answeredWrongSkillIds: new Set([...answeredWrong].toSorted()),
    bands,
    currentLanguageLevel,
    knownSkillIds: new Set([...knownSkillIds].toSorted()),
    lessons,
    levelFloor: getLevelFloor(
      getOwnLevel({
        goal: currentLanguageLevel ? { details: { level: currentLanguageLevel } } : goal,
      }),
    ),
    missedSkillIds: new Set([...missedSkillIds].toSorted()),
    // Absent rather than empty, so a plan no mock reorders keeps the inputs key it was saved with.
    ...(mockMisses.size > 0 && { mockMisses }),
    prerequisites: new Map([...prerequisites].toSorted(([a], [b]) => a.localeCompare(b))),
    readiness,
    ...(spokenSkillIds && { spokenSkillIds }),
    startLessonId,
    strongAreas: new Set([...strongAreas].toSorted()),
    unprovenWrittenSkillIds,
    ...(!path && goal.kind !== "exam" && { weeklyCheckpointMinutes: WEEKLY_CHECKPOINT_MINUTES }),
    ...(unitCalls && { unitCalls }),
    ...(weeklyCall && { weeklyConversationMinutes: CHECKPOINT_CALL_BLOCK_MINUTES }),
    writtenSkillIds,
    ...examFacts,
    ...(writing && { writing }),
  };
}

export function toPlannerGoal({
  kind,
  state,
  targetDate,
}: {
  kind: GoalKind;
  state: PlanState;
  targetDate: Date | null;
}): BuildPlanInput["goal"] {
  const { dailyMinutes, languageFocus } = state.goal;

  return {
    dailyMinutes,
    kind,
    ...(languageFocus === "conversation" && { languageFocus }),
    targetDate,
  };
}
