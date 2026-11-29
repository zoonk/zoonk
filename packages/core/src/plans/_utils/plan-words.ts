import "server-only";
import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { MAX_PICKABLE_DAILY_MINUTES, MIN_DAILY_MINUTES } from "../daily-minutes";
import { type PlanOperation } from "../plan-contract";
import {
  type OpenDeepening,
  type PlanEditLesson,
  getPlanEditLesson,
  matchPlannedTopic,
  prepareDeepening,
} from "./deepen-request";
import { withTopicPart } from "./focus-topic-part";
import { type PlanContext } from "./plan-context";
import { toPlanEditInput } from "./plan-edit-input";
import { loadPlanMemory } from "./plan-memory";
import { getPlanSummaryBasis, readFreshPlanSummary } from "./plan-summary";
import { toTopicSkills } from "./plan-topics";

type PlanEdit = Awaited<ReturnType<typeof interpretPlanEdit>>;
type TopicEdit = Extract<PlanEdit["data"]["operations"][number], { kind: "addTopics" }>;
type ResolvedEdits = { leftOut?: string[]; operations: PlanOperation[] };

async function resolveTopicEdits({
  context,
  edits,
}: {
  context: PlanContext;
  edits: TopicEdit[];
}): Promise<ResolvedEdits> {
  const requested = edits.flatMap((edit) => edit.topics.map((topic) => ({ edit, topic })));

  const candidates = await Promise.all(
    requested.map(async (entry) => ({
      ...entry,
      target: await matchPlannedTopic({ context, objective: entry.topic.name }),
    })),
  );

  const deepest = candidates.find(({ target }) => target);

  if (deepest?.target) {
    const operations = [
      await prepareDeepening({ context, lesson: deepest.target, objective: deepest.topic.name }),
    ];

    return {
      leftOut: candidates
        .filter((candidate) => candidate !== deepest)
        .map(({ topic }) => topic.name),
      operations,
    };
  }

  const newTopics = candidates.filter(({ target }) => target === undefined);
  const grouped = Map.groupBy(newTopics, ({ edit }) => edit);

  const additions = await Promise.all(
    [...grouped].map(async ([edit, entries]): Promise<PlanOperation[]> => {
      const skills = await toTopicSkills({
        context,
        startDate: edit.startDate,
        topics: entries.map(({ topic }) => topic),
      });

      return skills.length > 0 ? [{ kind: "addSkills", skills }] : [];
    }),
  );

  return {
    leftOut: candidates.filter(({ target }) => target === null).map(({ topic }) => topic.name),
    operations: additions.flat(),
  };
}

async function toPlanOperations({
  context,
  edit,
  request,
  examStrategy,
  lesson,
  open,
}: {
  context: PlanContext;
  edit: PlanEdit;
  examStrategy: PlanOperation | undefined;
  request: string;
  lesson?: PlanEditLesson;
  open?: OpenDeepening;
}): Promise<ResolvedEdits> {
  const explicit = edit.data.operations.find((operation) => operation.kind === "deepenTopic");

  if (explicit) {
    const revised = explicit.revise ? open?.operation : undefined;

    const target = revised
      ? await getPlanEditLesson({
          context,
          lessonId: revised.anchorLessonId,
          stepSkillId: revised.skillId,
          stepTopic: null,
        })
      : lesson;

    if (!target || (explicit.revise && !revised)) {
      return { operations: [] };
    }

    const objective = explicit.objective ?? revised?.objective ?? target.anchor.title;
    const payFrom = explicit.payFrom ?? revised?.payFrom;

    return {
      operations: [
        await prepareDeepening({
          context,
          count: explicit.lessons ?? (revised?.lessonIds.length || undefined),
          lesson: target,
          objective,
          payFrom,
        }),
      ],
    };
  }

  const topicEdits = edit.data.operations.filter((operation) => operation.kind === "addTopics");
  const topicChanges = await resolveTopicEdits({ context, edits: topicEdits });

  if (topicChanges.operations[0]?.kind === "deepenTopic") {
    return topicChanges;
  }

  const operations = await Promise.all(
    edit.data.operations.map(async (operation): Promise<PlanOperation | undefined> => {
      if (operation.kind === "deepenTopic" || operation.kind === "addTopics") {
        return undefined;
      }

      if (operation.kind === "addExamStrategy") {
        return examStrategy;
      }

      if (operation.kind === "focusAreas") {
        return withTopicPart({ context, operation, request });
      }

      return operation;
    }),
  );

  return {
    leftOut: topicChanges.leftOut,
    operations: [
      ...operations.filter((operation): operation is PlanOperation => operation !== undefined),
      ...topicChanges.operations,
    ],
  };
}

export async function interpretPlanWords({
  context,
  lesson,
  open,
  text,
}: {
  context: PlanContext;
  lesson?: PlanEditLesson;
  open?: OpenDeepening;
  text: string;
}) {
  const memory = await loadPlanMemory({
    goal: context.goal,
    need: `A change to the study plan: ${text}`,
  });

  const summary = readFreshPlanSummary({
    basis: getPlanSummaryBasis(context),
    value: context.plan.summary,
  });

  const examStrategy = summary?.advice.extraOffer?.operations.find(
    (operation) => operation.kind === "setExtras",
  );

  const edit = await interpretPlanEdit({
    dailyMinutesLimits: { max: MAX_PICKABLE_DAILY_MINUTES, min: MIN_DAILY_MINUTES },
    examStrategyOffered: examStrategy !== undefined,
    ...toPlanEditInput(context, lesson, open),
    memory,
    request: text,
  });

  const { leftOut = [], operations } = await toPlanOperations({
    context,
    edit,
    examStrategy,
    lesson,
    open,
    request: text,
  });

  return {
    data: {
      ...edit.data,
      leftOut: [...edit.data.leftOut, ...leftOut],
      operations,
      revises: edit.data.operations.some(
        (operation) => operation.kind === "deepenTopic" && operation.revise,
      )
        ? open?.id
        : undefined,
      understood: edit.data.understood && operations.length > 0,
    },
    provenance: edit.provenance,
  };
}
