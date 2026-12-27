import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { getSpeakingLevel } from "../../language/conversations/_utils/conversation-goal";
import { getUnitCallMinutes } from "../../language/conversations/conversation-rules";
import { readPlanClaimEvents } from "../../learner/facts/plan-claim-events";
import { type LearnerExamBlueprint, type Wording } from "../../library/exams/words/learner-exam";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { readBlockPayload } from "../../sessions/block-payload";
import { loadDeepeningPlannerLessons } from "../_utils/deepen-planner-lessons";
import { loadExtraPlanGraph } from "../_utils/extra-plan-graph";
import { findLessonFinishes } from "../_utils/lesson-finishes";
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
import { type SameTitleLinks, listSameTitleLessons } from "./repeated-lessons";

export async function loadStartedItemIds(
  client: TransactionClient,
  goalId: string,
): Promise<string[]> {
  const blocks = await client.query.studySessionBlocks.findMany({
    columns: { id: true, payload: true },
    where: { session: { goalId }, startedAt: { isNotNull: true }, status: "active" },
  });

  return [
    ...new Set(blocks.flatMap((block) => readBlockPayload(block).planItemId ?? [])),
  ].toSorted();
}

/**
 * A practice an earlier release's set opened and the learner hasn't finished has no place on the
 * path, which owes it. A path saved with stages has placed it already.
 */
async function hasOldPracticeOpen({
  client,
  context,
}: {
  client: TransactionClient;
  context: PlanContext;
}): Promise<boolean> {
  if (context.items.some((item) => item.stage !== null)) {
    return false;
  }

  const blocks = await client.query.studySessionBlocks.findMany({
    columns: { id: true, payload: true },
    where: {
      kind: "practice",
      session: { goalId: context.goal.id },
      startedAt: { isNotNull: true },
      status: "active",
    },
  });

  return blocks.some((block) => {
    const payload = readBlockPayload(block);
    return !payload.planItemId && !payload.longTask && !payload.daily;
  });
}

async function loadHeldLessons({
  client,
  lessonIds,
}: {
  client: TransactionClient;
  lessonIds: readonly string[];
}) {
  if (lessonIds.length === 0) {
    return new Set<string>();
  }

  const rows = await client.query.lessons.findMany({
    columns: { id: true },
    where: { id: { in: [...new Set(lessonIds)] }, setAsideAt: { isNotNull: true } },
  });

  return new Set(rows.map((lesson) => lesson.id));
}

async function loadSameTitleLinks({
  client,
  lessons,
}: {
  client: TransactionClient;
  lessons: Parameters<typeof listSameTitleLessons>[0];
}): Promise<SameTitleLinks> {
  const lessonIds = listSameTitleLessons(lessons);

  if (lessonIds.length === 0) {
    return new Map();
  }

  const rows = await client.query.lessons.findMany({
    columns: { id: true },
    where: { id: { in: lessonIds } },
    with: {
      chapters: {
        columns: {},
        with: { chapter: { columns: {}, with: { courses: { columns: { courseId: true } } } } },
      },
      skills: { columns: { skillId: true } },
    },
  });

  return new Map(
    rows.map(({ chapters, id, skills }) => [
      id,
      [
        ...chapters.flatMap(({ chapter }) => chapter.courses.map(({ courseId }) => courseId)),
        ...skills.map(({ skillId }) => skillId),
      ],
    ]),
  );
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
  client = db,
  context,
  known,
  now,
  quickLessonStandIns = false,
  relearnSkillIds,
  state,
  wording,
}: {
  client?: TransactionClient;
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

  const [{ resolved }, startedItemIds, oldPracticeOpen, quickLessons] = await Promise.all([
    known ?? loadExtraPlanGraph({ context, state, wording }),
    loadStartedItemIds(client, goal.id),
    hasOldPracticeOpen({ client, context }),
    loadQuickBaseLessons({ goal, standIns: quickLessonStandIns, state }),
  ]);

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
      timeZone: context.timeZone,
      userId: goal.userId,
    }),
    goal.kind === "language" && targetLanguage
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

  const lessonRows = [...inputs.lessons, ...quickLessons.values()];

  const [heldLessonIds, sameTitleLinks] = await Promise.all([
    loadHeldLessons({
      client,
      lessonIds: [
        ...items.flatMap((item) => item.lessonId ?? []),
        ...lessonRows.map((lesson) => lesson.lessonId),
      ],
    }),
    loadSameTitleLinks({
      client,
      lessons: [
        ...items.flatMap(({ lessonId, titleSnapshot }) =>
          lessonId ? [{ lessonId, title: titleSnapshot }] : [],
        ),
        ...lessonRows,
      ],
    }),
  ]);

  const planned = new Set(items.map((item) => item.lessonId));

  const finishedLessons = await findLessonFinishes({
    lessonIds: lessonRows.flatMap(({ lessonId }) => (planned.has(lessonId) ? [] : [lessonId])),
    planId: context.plan.id,
    tx: db,
  });

  const input: BuildPathInput = {
    ...inputs,
    bases,
    finishedLessons,
    goal: { kind: goal.kind },
    graph: weighted,
    heldLessonIds,
    items,
    lastStage: context.plan.lastStage,
    oldPracticeOpen,
    quickLessons,
    sameTitleLinks,
    settings,
    startedItemIds: new Set(startedItemIds),
    unitCallMinutes,
  };

  return {
    bases,
    examSubjects: loaded.examSubjects,
    fullGraph,
    input,
    reopenedItemIds,
    startedItemIds,
  };
}
