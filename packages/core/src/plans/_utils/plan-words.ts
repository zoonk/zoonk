import "server-only";
import { type PlanEditKind, interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { type PlanOperation } from "../plan-contract";
import {
  type OpenDeepening,
  type PlanEditLesson,
  type PlannedTopic,
  getPlanEditLesson,
  matchPlannedTopic,
  prepareDeepening,
} from "./deepen-request";
import { withTopicPart } from "./focus-topic-part";
import { type PlanContext } from "./plan-context";
import { loadSkillHeadings, toPlanEditInput } from "./plan-edit-input";
import { loadPlanMemory } from "./plan-memory";
import { toTopicSkills } from "./plan-topics";

type PlanEdit = Awaited<ReturnType<typeof interpretPlanEdit>>;
type TopicEdit = Extract<PlanEdit["data"]["operations"][number], { kind: "addTopics" }>;

type ResolvedEdits = {
  leftOut?: string[];
  operations: PlanOperation[];
  plannedTopics?: PlannedTopic[];
};

function describeTopic(name: string) {
  return `add lessons on ${name}`;
}

function describePlannedTopic({ title }: PlannedTopic) {
  return `${title} is already in the plan`;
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
        .map(({ target, topic }) =>
          target && "plannedTopic" in target
            ? describePlannedTopic(target.plannedTopic)
            : describeTopic(topic.name),
        ),
      operations,
    };
  }

  const newTopics = candidates.filter(({ target }) => target === undefined);
  const grouped = Map.groupBy(newTopics, ({ edit }) => edit);

  const additions = await Promise.all(
    [...grouped].map(async ([, entries]): Promise<PlanOperation[]> => {
      const skills = await toTopicSkills({ context, topics: entries.map(({ topic }) => topic) });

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
  lesson,
  open,
}: {
  context: PlanContext;
  edit: PlanEdit;
  request: string;
  lesson?: PlanEditLesson;
  open?: OpenDeepening;
}): Promise<ResolvedEdits> {
  const deepenings = edit.data.operations.filter((operation) => operation.kind === "deepenTopic");
  const [explicit] = deepenings;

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

    return {
      leftOut: deepenings
        .slice(1)
        .map(({ objective: other }) =>
          other ? `more lessons on ${other}` : "more lessons on this topic",
        ),
      operations: [
        await prepareDeepening({
          context,
          count: explicit.lessons ?? (revised?.lessonIds.length || undefined),
          lesson: target,
          objective,
        }),
      ],
    };
  }

  const topicEdits = edit.data.operations.filter((operation) => operation.kind === "addTopics");
  const topicChanges = await resolveTopicEdits({ context, edits: topicEdits });

  const focused = edit.data.operations
    .filter((operation) => operation.kind === "focusAreas")
    .map((operation) => withTopicPart({ context, operation, request }));

  return { ...topicChanges, operations: [...focused, ...topicChanges.operations] };
}

export async function interpretPlanWords({
  context,
  kind,
  lesson,
  lessons,
  open,
  text,
}: {
  context: PlanContext;
  /** The one kind the words are for. */
  kind: PlanEditKind;
  lesson?: PlanEditLesson;
  /** How many more lessons the learner asked for, when they said. */
  lessons?: number | null;
  open?: OpenDeepening;
  text: string;
}) {
  const [memory, headings] = await Promise.all([
    loadPlanMemory({ goal: context.goal, need: `A change to the study plan: ${text}` }),
    loadSkillHeadings(context),
  ]);

  const edit = await interpretPlanEdit({
    examStrategyOffered: (context.state.graph.extraSkills?.length ?? 0) > 0,
    ...toPlanEditInput({ context, headings, lesson, open }),
    kind,
    lessons,
    memory,
    request: text,
  });

  const {
    leftOut = [],
    operations,
    plannedTopics = [],
  } = await toPlanOperations({ context, edit, lesson, open, request: text });

  const [plannedTopic] = operations.length === 0 ? plannedTopics : [];

  return {
    data: {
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
    },
    provenance: edit.provenance,
  };
}
