import "server-only";
import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { MAX_PICKABLE_DAILY_MINUTES, MIN_DAILY_MINUTES } from "../daily-minutes";
import { type PlanOperation } from "../plan-contract";
import {
  type OpenDeepening,
  type PlanEditLesson,
  type PlannedTopic,
  getPlanEditLesson,
  matchPlannedTopic,
  prepareDeepening,
} from "./deepen-request";
import { describePlanOperation } from "./describe-plan-operation";
import { withTopicPart } from "./focus-topic-part";
import { type PlanContext } from "./plan-context";
import { loadSkillHeadings, toPlanEditInput } from "./plan-edit-input";
import { loadPlanMemory } from "./plan-memory";
import { getPlanSummaryBasis, readFreshPlanSummary } from "./plan-summary";
import { toTopicSkills } from "./plan-topics";

type PlanEdit = Awaited<ReturnType<typeof interpretPlanEdit>>;
type TopicEdit = Extract<PlanEdit["data"]["operations"][number], { kind: "addTopics" }>;

type ResolvedEdits = {
  leftOut?: string[];
  operations: PlanOperation[];
  plannedTopics?: PlannedTopic[];
};

type WordOperation = PlanEdit["data"]["operations"][number];

function describeDeferred(operation: WordOperation): string[] {
  if (operation.kind === "addTopics") {
    return operation.topics.map(({ name }) =>
      describeTopic({ name, startDate: operation.startDate }),
    );
  }

  if (operation.kind === "addExamStrategy") {
    return ["add exam strategy lessons"];
  }

  if (operation.kind === "deepenTopic") {
    return [
      operation.objective ? `more lessons on ${operation.objective}` : "more lessons on this topic",
    ];
  }

  return [describePlanOperation(operation)];
}

function describeTopic({ name, startDate }: { name: string; startDate: string | null }) {
  return startDate ? `add lessons on ${name} starting on ${startDate}` : `add lessons on ${name}`;
}

function describePlannedTopic({ date, title }: PlannedTopic) {
  return date ? `${title} is already scheduled on ${date}` : `${title} is already in the plan`;
}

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

  const deepest = candidates.find(({ target }) => target && "anchor" in target);

  if (deepest?.target && "anchor" in deepest.target) {
    const operations = [
      await prepareDeepening({ context, lesson: deepest.target, objective: deepest.topic.name }),
    ];

    return {
      leftOut: candidates
        .filter((candidate) => candidate !== deepest)
        .map(({ edit, target, topic }) =>
          target && "plannedTopic" in target
            ? describePlannedTopic(target.plannedTopic)
            : describeTopic({ name: topic.name, startDate: edit.startDate }),
        ),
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
    operations: additions.flat(),
    plannedTopics: candidates.flatMap(({ target }) =>
      target && "plannedTopic" in target ? [target.plannedTopic] : [],
    ),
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

    const payFrom = explicit.clearDonorRestriction
      ? undefined
      : (explicit.payFrom ?? revised?.payFrom);

    return {
      leftOut: edit.data.operations
        .filter((operation) => operation !== explicit)
        .flatMap((operation) => describeDeferred(operation)),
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
    const deferred = edit.data.operations.filter((operation) => operation.kind !== "addTopics");

    return {
      ...topicChanges,
      leftOut: [
        ...deferred.flatMap((operation) => describeDeferred(operation)),
        ...(topicChanges.leftOut ?? []),
      ],
    };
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
    plannedTopics: topicChanges.plannedTopics,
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
  const [memory, headings] = await Promise.all([
    loadPlanMemory({ goal: context.goal, need: `A change to the study plan: ${text}` }),
    loadSkillHeadings(context),
  ]);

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
    ...toPlanEditInput({ context, headings, lesson, open }),
    memory,
    request: text,
  });

  const {
    leftOut = [],
    operations,
    plannedTopics = [],
  } = await toPlanOperations({ context, edit, examStrategy, lesson, open, request: text });

  const [plannedTopic] = operations.length === 0 ? plannedTopics : [];

  return {
    data: {
      ...edit.data,
      leftOut: [
        ...edit.data.leftOut,
        ...leftOut,
        ...plannedTopics.slice(plannedTopic ? 1 : 0).map((topic) => describePlannedTopic(topic)),
      ],
      operations,
      plannedTopic,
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
