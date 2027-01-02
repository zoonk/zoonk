import "server-only";
import { toPartName } from "@zoonk/ai/tasks/plans/focus-part-names";
import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { db } from "@zoonk/db";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { withTopicPart } from "./_utils/focus-topic-part";
import { applyChangeOperations } from "./_utils/part-areas";
import { type PlanContext } from "./_utils/plan-context";
import { loadSkillHeadings, toPlanEditInput } from "./_utils/plan-edit-input";
import {
  PlanSetupTaskEndedError,
  endPlanSetupTask,
  endPlanSetupTaskWith,
  isPlanSetupTaskOwed,
} from "./_utils/plan-setup-tasks";
import { loadPlanAtToken } from "./_utils/plan-token";
import { namesTopic, readWeakTopics } from "./_utils/weak-topics";
import { type PathOperation } from "./path-plan-contract";
import { getSkillArea } from "./path/graph-areas";
import { type FocusPart } from "./path/plan-state";
import { type AddedSkill } from "./plan-contract";
import { refreshGoalPath } from "./refresh-goal-path";

/** Where the plan teaches one topic: whole areas, or `parts` of them. */
type WeakTopicPlace = { areas: string[]; parts: FocusPart[]; topic: string };

/** Internal workflow bridge: the goal comes from its authorized run. Empty once the task ended. */
export async function listOwedWeakTopics(goalId: string): Promise<string[]> {
  if (!(await isPlanSetupTaskOwed({ goalId, task: "focus" }))) {
    return [];
  }

  const goal = await db.query.goals.findFirst({
    columns: { details: true },
    where: { id: goalId },
  });

  return readWeakTopics(goal?.details);
}

/** Null when nothing in the plan teaches it. */
export async function placeWeakTopic({
  goalId,
  topic,
}: {
  goalId: string;
  topic: string;
}): Promise<WeakTopicPlace | null> {
  const context = await loadPlanAtToken(goalId);

  if (!context) {
    return null;
  }

  const request = `More time on what is hard for me: ${topic}`;

  const { data } = await interpretPlanEdit({
    ...toPlanEditInput({ context, headings: await loadSkillHeadings(context) }),
    kind: "focusAreas",
    request,
  });

  const operation = data.operations.find((change) => change.kind === "focusAreas");

  if (!operation) {
    return null;
  }

  const { areas, parts = [] } = withTopicPart({ context, operation, request: topic });
  return { areas, parts, topic };
}

/** Whether these areas say the topic by its name: in a skill, a syllabus line or a lesson. */
function isNamedInPlan({
  context,
  place: { areas, topic },
}: {
  context: PlanContext;
  place: WeakTopicPlace;
}): boolean {
  const skills = context.state.graph.skills.filter((skill) => areas.includes(getSkillArea(skill)));
  const ids = new Set(skills.map((skill) => skill.skillId));
  const lessons = context.items.filter((item) => ids.has(item.skillId ?? ""));

  return [
    ...skills.flatMap((skill) => [skill.name, ...(skill.topics ?? [])]),
    ...lessons.map((item) => item.titleSnapshot),
  ].some((text) => namesTopic({ text, topic }));
}

/** The buddy adds a topic at this size too (`toTopicSkills`). */
const MAX_TOPIC_LESSONS = 8;

/**
 * An exam's syllabus can hold a topic inside a wider one (slope inside linear equations), and its
 * plan then leaves out the lessons its course has on exactly that. They're the course's own, found
 * by the topic's name, so nothing the learner typed reaches content others share.
 */
async function findCourseSkills({
  area,
  context,
  place: { parts, topic },
}: {
  area: string;
  context: PlanContext;
  place: WeakTopicPlace;
}): Promise<AddedSkill[]> {
  const { goal, state } = context;
  const taught = new Set(parts.flatMap((part) => part.skillIds));
  const wider = state.graph.skills.filter((skill) => taught.has(skill.skillId));
  const courseId = wider.flatMap((skill) => skill.courseIds ?? [])[0] ?? goal.primaryCourseId;

  if (!courseId) {
    return [];
  }

  const visible = libraryRowsVisibleTo(goal.userId);

  const rows = await db.query.lessonSkills.findMany({
    columns: { lessonId: true, skillId: true },
    where: {
      lesson: {
        ...visible,
        chapters: { chapter: { ...visible, courses: { courseId } } },
        setAsideAt: { isNull: true },
      },
      skillId: { notIn: state.graph.skills.map((skill) => skill.skillId) },
    },
    with: { skill: { columns: { name: true } } },
  });

  const named = rows.filter((row) => namesTopic({ text: row.skill.name, topic }));
  const beforeSkillId = wider[0]?.skillId ?? null;

  return [...Map.groupBy(named, (row) => row.skillId)].map(([skillId, lessons]) => ({
    area,
    beforeSkillId,
    courseId,
    lessons: Math.min(lessons.length, MAX_TOPIC_LESSONS),
    name: lessons[0]?.skill.name ?? topic,
    skillId,
  }));
}

type PlacedTopic = Omit<WeakTopicPlace, "topic"> & { added: AddedSkill[] };

/** What the course teaches on exactly that leads, instead of the wider skills the plan has it in. */
async function toPlacedTopic({
  context,
  place,
}: {
  context: PlanContext;
  place: WeakTopicPlace;
}): Promise<PlacedTopic> {
  const { areas, parts, topic } = place;
  const name = toPartName(topic);
  const [main] = parts;

  const added =
    main && !isNamedInPlan({ context, place })
      ? await findCourseSkills({ area: main.area, context, place })
      : [];

  return main && added.length > 0
    ? {
        added,
        areas: [main.area],
        parts: [{ area: main.area, name, skillIds: added.map((skill) => skill.skillId) }],
      }
    : { added, areas, parts: parts.map((part) => ({ ...part, name })) };
}

async function toFocusOperations({
  context,
  places,
}: {
  context: PlanContext;
  places: readonly WeakTopicPlace[];
}): Promise<PathOperation[]> {
  const placed = await Promise.all(places.map((place) => toPlacedTopic({ context, place })));
  const added = placed.flatMap((topic) => topic.added);

  // An area one topic takes whole stays whole, whatever part of it another names.
  const whole = new Set(
    placed.flatMap(({ areas, parts }) =>
      areas.filter((area) => !parts.some((part) => part.area === area)),
    ),
  );

  return [
    ...(added.length > 0
      ? [{ kind: "addSkills" as const, skills: uniqueBy(added, (skill) => skill.skillId) }]
      : []),
    {
      areas: [...new Set(placed.flatMap(({ areas }) => areas))],
      kind: "focusAreas",
      parts: placed.flatMap(({ parts }) => parts).filter((part) => !whole.has(part.area)),
    },
  ];
}

/**
 * The exam keeps every subject, and what the learner said is hard for them comes first where what
 * it builds on allows, as if they had asked for it in the plan's own focus, where they can change
 * it. A focus they already chose stays.
 */
export async function focusWeakTopics({
  goalId,
  places,
}: {
  goalId: string;
  places: readonly WeakTopicPlace[];
}): Promise<void> {
  const task = { goalId, task: "focus" as const };

  const refreshed =
    places.length > 0 &&
    (await refreshGoalPath({
      extraWrites: endPlanSetupTaskWith(task),
      goalId,
      selectUpdate: async (context) => {
        if (context.state.settings.focusAreas.length > 0) {
          return null;
        }

        const operations = await toFocusOperations({ context, places });
        const applied = await applyChangeOperations({ context, operations });
        return "error" in applied ? null : { state: applied.state };
      },
    }).catch((error: unknown) => {
      if (error instanceof PlanSetupTaskEndedError) {
        return { status: "unchanged" as const };
      }

      throw error;
    }));

  if (!refreshed || refreshed.status !== "refreshed") {
    await endPlanSetupTask(task);
  }
}
