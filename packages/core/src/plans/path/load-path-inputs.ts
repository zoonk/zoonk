import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import { getUnitCallMinutes } from "../../language/conversations/conversation-rules";
import { readPlanClaimEvents } from "../../learner/facts/plan-claim-events";
import { type LearnerExamBlueprint, type Wording } from "../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { loadDeepeningPlannerLessons } from "../_utils/deepen-planner-lessons";
import { loadExtraPlanGraph } from "../_utils/extra-plan-graph";
import { type PlanContext } from "../_utils/plan-context";
import { getLanguageDetails } from "../_utils/plan-unchanged";
import { loadPlannerExamFacts, loadPlannerInputs } from "../_utils/planner-inputs";
import { loadQuickBaseLessons } from "../_utils/quick-bases";
import { shapePlannerInputs } from "../_utils/replan-input";
import { readCourseWeights } from "../path/course-weights";
import { weighGraphForExam } from "../path/exam-weights";
import { findPathBases, hasPossiblePathBases } from "../path/plan-bases";
import { type PlanState } from "../path/plan-state";
import { reopenWrittenTestOuts } from "../path/written-test-outs";
import { type BuildPathInput } from "./build-path";
import { withLessonSubjects } from "./lesson-subject";

function isUnstarted(stops: readonly { blockId: string | null; status: string }[]) {
  return stops.every((stop) => stop.status === "todo" && stop.blockId === null);
}

/**
 * A mock, essay or test the plan brought on its own that the learner's change now holds back: a
 * mock they dated comes before any of them, and mocks they turned off take the all-topic test too.
 */
function heldLongTask({
  after,
  before,
  kind,
}: {
  after: PlanState["settings"];
  before: PlanState["settings"];
  kind: string;
}): boolean {
  if (kind === "lessons") {
    return false;
  }

  const dates = after.mocks.turns.some(
    (turn) => !before.mocks.turns.some((old) => old.id === turn.id),
  );

  return dates || (kind !== "essay" && after.mocks.cadence === "off");
}

/** A set prepared between lessons can follow a change of subjects or focus until the learner acts on a stop. */
export async function loadPathSet(
  client: Pick<TransactionClient, "goalSet">,
  context: PlanContext,
  state: PlanState,
) {
  const set = await client.goalSet.findFirst({
    select: {
      id: true,
      kind: true,
      stops: {
        orderBy: { position: "asc" },
        select: { blockId: true, key: true, kind: true, status: true },
      },
    },
    where: { finishedAt: null, goalId: context.goal.id },
  });

  const before = context.state.settings;
  const after = state.settings;

  if (set && isUnstarted(set.stops) && heldLongTask({ after, before, kind: set.kind })) {
    return { keys: [], replaceId: set.id };
  }

  const focusChanged =
    context.goal.kind === "exam" &&
    (!isDeepStrictEqual(before.focusAreas, after.focusAreas) ||
      !isDeepStrictEqual(before.focusParts, after.focusParts) ||
      !isDeepStrictEqual(before.reducedAreas, after.reducedAreas));

  if (
    set &&
    (focusChanged || !isDeepStrictEqual(before.skippedAreas, after.skippedAreas)) &&
    set.stops.some((stop) => stop.kind === "lesson") &&
    set.stops.every((stop) => stop.status === "todo" && stop.blockId === null)
  ) {
    return { keys: [], replaceId: set.id };
  }

  return { keys: set?.stops.map((stop) => stop.key) ?? [], replaceId: null };
}

async function loadSetLessonKeys(
  client: Pick<TransactionClient, "goalSet">,
  goalId: string,
): Promise<Set<string>> {
  const sets = await client.goalSet.findMany({
    select: { stops: { select: { key: true }, where: { kind: "lesson" } } },
    where: { goalId },
  });

  return new Set(sets.flatMap((set) => set.stops.map((stop) => stop.key)));
}

async function loadHeldLessons({
  client,
  lessonIds,
}: {
  client: Pick<TransactionClient, "lesson">;
  lessonIds: readonly string[];
}) {
  if (lessonIds.length === 0) {
    return new Set<string>();
  }

  const rows = await client.lesson.findMany({
    select: { id: true },
    where: { id: { in: [...new Set(lessonIds)] }, setAsideAt: { not: null } },
  });

  return new Set(rows.map((lesson) => lesson.id));
}

export async function loadSavedPathBases({
  blueprint,
  context,
  now,
}: {
  blueprint: LearnerExamBlueprint | null;
  context: PlanContext;
  now: Date;
}) {
  const { goal, state } = context;
  const wording = "read";

  // A language aim filters the graph by level and can change what counts as a base.
  if (goal.kind === "language") {
    const loaded = await loadPathInputs({ context, now, state, wording });
    return loaded.bases;
  }

  const { resolved } = await loadExtraPlanGraph({ context, read: { blueprint }, state, wording });

  const [exam, prerequisites] = await Promise.all([
    loadPlannerExamFacts({ blueprint, goal, graph: resolved, picks: state.settings }),
    loadSkillPrerequisites(resolved.skills.map(({ skillId }) => skillId)),
  ]);

  const graph = { ...resolved, skills: resolved.skills.filter((skill) => !skill.extra) };

  if (!hasPossiblePathBases({ graph, prerequisites, topicLevels: exam.topicLevels })) {
    return [];
  }

  const loaded = await loadPathInputs({
    context,
    known: {
      resolved,
      sources: {
        blueprint,
        exam,
        prerequisites,
        readPlanEvents: () => readPlanClaimEvents(goal.userId, goal.id),
      },
    },
    now,
    state,
    wording,
  });

  return loaded.bases;
}

export async function loadPathInputs({
  client = prisma,
  context,
  known,
  now,
  quickLessonStandIns = false,
  relearnSkillIds,
  state,
  wording,
}: {
  client?: Pick<TransactionClient, "goalSet" | "lesson">;
  context: PlanContext;
  known?: {
    resolved: PlanState["graph"];
    sources: NonNullable<Parameters<typeof loadPlannerInputs>[0]["sources"]>;
  };
  now: Date;
  relearnSkillIds?: ReadonlySet<string>;
  state: PlanState;
  /** `read` for a path worked out only to be shown, which may show an exam's official words. */
  wording?: Wording;
  /** For a preview: counts the quick lessons its change will create before they exist. */
  quickLessonStandIns?: boolean;
}) {
  const { goal } = context;

  const [{ resolved: source }, pathSet, setLessonKeys, quickLessons] = await Promise.all([
    known ?? loadExtraPlanGraph({ context, state, wording }),
    loadPathSet(client, context, state),
    loadSetLessonKeys(client, goal.id),
    loadQuickBaseLessons(state.settings, { standIns: quickLessonStandIns }),
  ]);

  // An older learn graph can name fewer phases than the stops its plan saved; the stops stay.
  const resolved =
    goal.kind === "learn" &&
    state.graph.phases === context.state.graph.phases &&
    source.phases.length < context.phases.length
      ? { ...source, phases: context.phases.map(({ milestone, name }) => ({ milestone, name })) }
      : source;

  const details = getLanguageDetails({ goal, state }) ?? goal.details;
  const languageFocus = state.goal.languageFocus ?? "balanced";
  const targetLanguage = goal.targetLanguage;

  const [loaded, unitCallMinutes] = await Promise.all([
    loadPlannerInputs({
      difficultyBias: state.settings.difficultyBias,
      examPicks: state.settings,
      goal: { ...goal, details },
      graph: resolved,
      languageFocus,
      mockReplan: state.settings.mockReplan,
      now,
      sources: known?.sources,
      userId: goal.userId,
    }),
    goal.kind === "language" && targetLanguage && languageFocus === "conversation"
      ? getSpeakingLevel({ goal, targetLanguage, userId: goal.userId }).then((level) =>
          getUnitCallMinutes(level),
        )
      : undefined,
  ]);

  const lessons = await loadDeepeningPlannerLessons({
    lessons: loaded.lessons,
    settings: state.settings,
    userId: goal.userId,
  });

  const { items, reopenedItemIds } = reopenWrittenTestOuts({
    items: withLessonSubjects(context.items, context.state.graph),
    unprovenSkillIds: loaded.unprovenWrittenSkillIds,
  });

  const { fullGraph, graph, inputs } = shapePlannerInputs({
    context: { ...context, items },
    examDomains: loaded.examDomains,
    loaded: {
      ...loaded,
      lessons,
      missedSkillIds: new Set([...loaded.missedSkillIds, ...(relearnSkillIds ?? [])]),
    },
    resolved,
    state,
    writtenSkillIds: loaded.writtenSkillIds,
  });

  const weighted = weighGraphForExam({
    areaShares: loaded.areaShares,
    courseWeights: readCourseWeights(details),
    graph,
    topicLevels: loaded.topicLevels,
  });

  const settings = { ...state.settings, writtenSkillIds: loaded.writtenSkillIds };

  const bases = findPathBases({
    ...inputs,
    graph: { ...weighted, skills: weighted.skills.filter((skill) => !skill.extra) },
    items,
    quickLessons,
    settings,
    topicLevels: loaded.topicLevels ?? [],
  });

  const heldLessonIds = await loadHeldLessons({
    client,
    lessonIds: [
      ...items.flatMap((item) => item.lessonId ?? []),
      ...inputs.lessons.map((lesson) => lesson.lessonId),
      ...[...quickLessons.values()].map((lesson) => lesson.lessonId),
    ],
  });

  const input: BuildPathInput = {
    ...inputs,
    bases,
    goal: { kind: goal.kind },
    graph: weighted,
    heldLessonIds,
    items,
    openSetKeys: new Set(pathSet.keys),
    quickLessons,
    setLessonKeys,
    settings,
    unitCallMinutes,
  };

  return { bases, examSubjects: loaded.examSubjects, fullGraph, input, pathSet, reopenedItemIds };
}
