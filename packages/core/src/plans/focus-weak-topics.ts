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

function withLessonsOnWriting(context: PlanContext): PlanContext {
  const skills = context.state.graph.skills.map((skill) => ({ ...skill, asked: true }));
  return { ...context, state: { ...context.state, graph: { ...context.state.graph, skills } } };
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

  const headings = await loadSkillHeadings(context);

  // A written test has no lessons until the learner asks for them, which naming it does.
  const { data } = await interpretPlanEdit({
    ...toPlanEditInput({ context: withLessonsOnWriting(context), headings }),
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
    with: { lesson: { columns: { title: true } }, skill: { columns: { name: true } } },
  });

  const bySkill = rows.filter((row) => namesTopic({ text: row.skill.name, topic }));
  const byLesson = rows.filter((row) => namesTopic({ text: row.lesson.title, topic }));
  const beforeSkillId = wider[0]?.skillId ?? null;

  // A lesson can teach two skills, and either one brings it.
  const named = bySkill.length > 0 ? bySkill : uniqueBy(byLesson, (row) => row.lessonId);

  return uniqueBy(named, (row) => row.skillId).map(({ skill, skillId }) => ({
    area,
    beforeSkillId,
    courseId,
    lessons: Math.min(rows.filter((row) => row.skillId === skillId).length, MAX_TOPIC_LESSONS),
    name: skill.name,
    skillId,
  }));
}

/** The written test's topics among these, which only get lessons once the learner asks for them. */
function listWrittenSkills({
  context,
  place: { areas, parts },
}: {
  context: PlanContext;
  place: WeakTopicPlace;
}): AddedSkill[] {
  const named = new Set(parts.flatMap((part) => part.skillIds));
  const whole = new Set(areas.filter((area) => !parts.some((part) => part.area === area)));

  return context.state.graph.skills.flatMap((skill) => {
    const area = getSkillArea(skill);

    return skill.outcome && !skill.asked && (whole.has(area) || named.has(skill.skillId))
      ? [
          {
            area,
            beforeSkillId: null,
            lessons: skill.lessons,
            name: skill.name,
            skillId: skill.skillId,
          },
        ]
      : [];
  });
}

type PlacedTopic = WeakTopicPlace & { added: AddedSkill[] };

/** What the course teaches on exactly that leads, instead of the wider skills the plan has it in. */
async function toPlacedTopic({
  context,
  place,
}: {
  context: PlanContext;
  place: WeakTopicPlace;
}): Promise<PlacedTopic> {
  const [main] = place.parts;

  const found =
    main && !isNamedInPlan({ context, place })
      ? await findCourseSkills({ area: main.area, context, place })
      : [];

  return main && found.length > 0
    ? {
        added: found,
        areas: [main.area],
        parts: [{ ...main, skillIds: found.map((skill) => skill.skillId) }],
        topic: place.topic,
      }
    : { ...place, added: listWrittenSkills({ context, place }) };
}

/** What the learner gave less time or left out since stays so. */
function keepOpenAreas({
  context,
  place,
}: {
  context: PlanContext;
  place: WeakTopicPlace;
}): WeakTopicPlace[] {
  const { reducedAreas, skippedAreas } = context.state.settings;
  const isOpen = (area: string) => !reducedAreas.includes(area) && !skippedAreas.includes(area);
  const areas = place.areas.filter((area) => isOpen(area));

  return areas.length > 0
    ? [{ ...place, areas, parts: place.parts.filter((part) => isOpen(part.area)) }]
    : [];
}

async function toFocusOperations({
  context,
  places,
}: {
  context: PlanContext;
  places: readonly WeakTopicPlace[];
}): Promise<PathOperation[]> {
  const open = places.flatMap((place) => keepOpenAreas({ context, place }));
  const placed = await Promise.all(open.map((place) => toPlacedTopic({ context, place })));
  const added = placed.flatMap((topic) => topic.added);
  const narrowed = new Set(placed.flatMap(({ parts }) => parts.map((part) => part.area)));

  const parts = placed.flatMap((place) =>
    place.parts.map((part) => ({ ...part, name: toPartName(place.topic) })),
  );

  // "Math, mostly fractions": the whole subject is a part too, after its topic, so fractions lead.
  const whole = placed.flatMap((place) =>
    place.areas
      .filter((area) => narrowed.has(area) && !place.parts.some((part) => part.area === area))
      .map((area) => ({
        area,
        name: toPartName(place.topic),
        skillIds: context.state.graph.skills.flatMap((skill) =>
          getSkillArea(skill) === area ? [skill.skillId] : [],
        ),
      })),
  );

  const areas = [...new Set(placed.flatMap((topic) => topic.areas))];

  return [
    ...(added.length > 0
      ? [{ kind: "addSkills" as const, skills: uniqueBy(added, (skill) => skill.skillId) }]
      : []),
    ...(areas.length > 0
      ? [{ areas, kind: "focusAreas" as const, parts: [...parts, ...whole] }]
      : []),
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

        if (operations.length === 0) {
          return null;
        }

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
