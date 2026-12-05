import "server-only";
import { type GoalKind } from "@zoonk/db";
import { getKnownSubjects } from "../../learner/placement/placement-contract";
import { chooseBases } from "../planner/base-choices";
import { type BossMinutes } from "../planner/boss-minutes";
import { type BuildPlanInput } from "../planner/build-plan";
import { readCourseWeights } from "../planner/course-weights";
import { type ExamDomains, sizeExamDomains } from "../planner/exam-domain-size";
import { weighGraphForExam } from "../planner/exam-weights";
import { getShownPhaseEnds } from "../planner/kept-phase-ends";
import { sizeLanguageGraph } from "../planner/language-size";
import { toExamWindows } from "../planner/plan-phases";
import { type PlanState } from "../planner/plan-state";
import { getBossKey } from "../planner/plan-units";
import { getSettledSkillIds, getStartedSkillIds } from "../planner/settled-skills";
import { reopenWrittenTestOuts } from "../planner/written-test-outs";
import { loadRunBossFacts } from "./boss-plan-facts";
import { isTodayShown, loadPlanCarryOver } from "./carried-lessons";
import { choosePlanSettings } from "./choose-plan-pace";
import { loadDeepeningPlannerLessons } from "./deepen-planner-lessons";
import { loadExtraPlanGraph } from "./extra-plan-graph";
import { listFinishedDays } from "./finished-days";
import { keepPastBasicsBands } from "./level-bands";
import { type PlanContext, getStateTargetDate } from "./plan-context";
import { getGoalUpdate } from "./plan-unchanged";
import { loadPlannerInputs } from "./planner-inputs";
import { loadQuickBaseLessons } from "./quick-bases";
import { type ComputePlanRequest } from "./replan";

function listSavedBossMinutes(items: PlanContext["items"]): BossMinutes {
  return new Map(
    items.flatMap((item) =>
      item.kind === "boss" && typeof item.minutes === "number"
        ? [[getBossKey(item.phase), item.minutes] as const]
        : [],
    ),
  );
}

function shapePlannerInputs<
  Loaded extends Pick<
    Awaited<ReturnType<typeof loadPlannerInputs>>,
    "bands" | "currentLanguageLevel" | "lessons" | "missedSkillIds"
  >,
>({
  context,
  examDomains,
  loaded,
  resolved,
  state,
  writtenSkillIds,
}: {
  context: PlanContext;
  examDomains?: ExamDomains;
  loaded: Loaded;
  resolved: PlanState["graph"];
  state: PlanState;
  writtenSkillIds?: readonly string[];
}) {
  const settledSkillIds = getSettledSkillIds({ ...loaded, items: context.items });

  const sized = sizeExamDomains({
    domains: examDomains,
    graph: resolved,
    lessons: loaded.lessons,
    settled: settledSkillIds,
    written: new Set(writtenSkillIds),
  });

  const { graph: fullGraph, planned: graph } = sizeLanguageGraph({
    bands: loaded.bands,
    currentLevel: loaded.currentLanguageLevel,
    goal: context.goal,
    graph: sized,
    keepSkillIds: new Set([...loaded.missedSkillIds, ...getStartedSkillIds(context.items)]),
    settledSkillIds,
    state,
  });

  return {
    fullGraph,
    graph,
    inputs: {
      ...loaded,
      lessons: keepPastBasicsBands({
        graph,
        keepSkillIds: loaded.missedSkillIds,
        lessons: loaded.lessons,
        pastBasicsAreas: state.settings.pastBasicsAreas,
      }),
    },
  };
}

export async function loadReplanFacts({
  carrySnapshot,
  context,
  mode,
  now = new Date(),
  pace: paceSource = "saved",
  readExamOptionSource,
  state,
  todayShown: shownToday,
}: Pick<
  ComputePlanRequest,
  "carrySnapshot" | "context" | "mode" | "now" | "pace" | "readExamOptionSource" | "todayShown"
> & { state: PlanState }) {
  const {
    extraSkills,
    getActiveItemIds,
    resolved: source,
  } = await loadExtraPlanGraph({ context, now, readExamOptionSource, state });

  const resolved =
    context.goal.kind === "learn" &&
    state.graph.phases === context.state.graph.phases &&
    source.phases.length < context.phases.length
      ? { ...source, phases: context.phases.map(({ milestone, name }) => ({ milestone, name })) }
      : source;

  const targetDate = getStateTargetDate(state);
  const details = getGoalUpdate({ context, state })?.details ?? context.goal.details;

  const [
    {
      areaShares,
      examDomains,
      examSubjects,
      materialExam,
      topicLevels,
      unprovenWrittenSkillIds,
      writtenSkillIds,
      ...loaded
    },
    carryOver,
    todayShown,
    quick,
  ] = await Promise.all([
    loadPlannerInputs({
      difficultyBias: state.settings.difficultyBias,
      examPicks: state.settings,
      goal: { ...context.goal, details },
      graph: resolved,
      languageFocus: state.goal.languageFocus ?? "balanced",
      mockReplan: state.settings.mockReplan,
      now,
      skippedAreas: state.settings.skippedAreas,
      targetDate,
      userId: context.goal.userId,
    }),
    loadPlanCarryOver({ context, mode, snapshot: carrySnapshot }),
    shownToday ??
      (mode === "automatic" && isTodayShown({ goalId: context.goal.id, today: context.today })),
    loadQuickBaseLessons(state.settings),
  ]);

  const lessons = await loadDeepeningPlannerLessons({
    lessons: loaded.lessons,
    settings: state.settings,
    userId: context.goal.userId,
  });

  const project = (forContext: PlanContext) => {
    const { items, reopenedItemIds } = reopenWrittenTestOuts({
      items: forContext.items,
      unprovenSkillIds: unprovenWrittenSkillIds,
    });

    return {
      ...shapePlannerInputs({
        context: { ...forContext, items },
        examDomains,
        loaded: { ...loaded, lessons },
        resolved,
        state,
        writtenSkillIds,
      }),
      items,
      reopenedItemIds,
    };
  };

  const initial = project(context);

  const [bossFacts, settings] = await Promise.all([
    loadRunBossFacts({ context, graph: initial.graph, lessons: initial.inputs.lessons, quick }),
    choosePlanSettings({ context, inputs: initial.inputs, now, paceSource, state }),
  ]);

  return {
    areaShares,
    bossFacts,
    carryOver,
    examSubjects,
    extraSkills,
    getActiveItemIds,
    materialExam,
    project: (forContext: PlanContext) => (forContext === context ? initial : project(forContext)),
    quick,
    settings,
    targetDate,
    todayShown,
    topicLevels,
    writtenSkillIds,
  };
}

/** Only a conversation focus reaches the planner, so a balanced plan keeps the inputs key it had. */
function toPlannerGoal({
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

export async function readReplanInputs(request: ComputePlanRequest & { state: PlanState }) {
  const {
    context,
    mode,
    keepPhaseDates = mode === "automatic",
    movedEnds,
    releasedPhases,
    setAsideLeftWork = false,
    state,
    sharedReads,
    ...options
  } = request;

  const {
    areaShares,
    bossFacts,
    carryOver,
    examSubjects,
    extraSkills,
    getActiveItemIds,
    materialExam,
    project,
    quick,
    settings: readSettings,
    targetDate,
    todayShown,
    topicLevels,
    writtenSkillIds,
  } = await (sharedReads?.facts() ?? loadReplanFacts(request));

  const { fullGraph, graph, inputs, items, reopenedItemIds } = project(context);

  const settings = sharedReads?.mockMisses
    ? { ...readSettings, mockReplan: state.settings.mockReplan }
    : readSettings;

  const mockMisses = sharedReads?.mockMisses ?? inputs.mockMisses;
  const extras = graph.skills.filter((skill) => skill.extra);

  const weighted = weighGraphForExam({
    areaShares,
    courseWeights: readCourseWeights(context.goal.details),
    graph: { ...graph, skills: graph.skills.filter((skill) => !skill.extra) },
    topicLevels,
  });

  const { advise, input } = chooseBases({
    ...inputs,
    ...(mockMisses && { mockMisses }),
    bossFacts,
    bossMinutes: listSavedBossMinutes(items),
    bringBackSetAside: options.bringBackSetAside ?? false,
    carryOver: carryOver && {
      ...carryOver,
      todayExceptAreas: options.todayExceptAreas ?? carryOver.todayExceptAreas ?? null,
    },
    examWindows: toExamWindows(context.phases),
    extras: {
      activeItemIds: getActiveItemIds(context),
      bringBack: options.bringBackExtras ?? false,
      previousSkillIds: new Set(extraSkills.keys()),
    },
    finishedOn: listFinishedDays({ items, timeZone: context.timeZone }),
    goal: toPlannerGoal({ kind: context.goal.kind, state, targetDate }),
    goalId: context.goal.id,
    graph: { ...weighted, skills: [...weighted.skills, ...extras] },
    items,
    knownAreas: new Set([...getKnownSubjects(context.goal), ...state.settings.pastBasicsAreas]),
    // Like a test-out ahead (`withTestOutsAhead`), reopened lessons lay the plan out again from today.
    mode: reopenedItemIds.length > 0 ? "forced" : mode,
    movesPhaseEnds: !keepPhaseDates || movedEnds !== undefined || releasedPhases !== undefined,
    noticeAreas: areaShares ? new Set(areaShares.keys()) : null,
    openedKeys: options.openedKeys,
    paceFactor: settings.pace.factor,
    phaseEnds: keepPhaseDates
      ? getShownPhaseEnds({
          items,
          moved: movedEnds,
          phases: context.phases,
          released: releasedPhases,
        })
      : undefined,
    quickLessons: quick,
    setAsideLeftWork,
    settings,
    today: context.today,
    todayShown,
    topicLevels,
  });

  return {
    advise,
    examSubjects,
    extraSkills,
    fullGraph,
    graph,
    input,
    materialExam,
    reopenedItemIds,
    settings,
    writtenSkillIds,
  };
}
