import { type PlanItem } from "@zoonk/db";
import { readUnitCallFact } from "../_utils/unit-call-fact";
import { isWorkFinished } from "../_utils/work-progress";
import { getKeptBaseChoices, withBaseChoices } from "../path/chosen-bases";
import { type PlanBase } from "../path/plan-bases";
import { LEARN_KINDS } from "../path/plan-item-rules";
import { type ExistingPlanItem, getUnitCallKey } from "../path/plan-items";
import { type PlanGraph } from "../path/plan-state";
import { type QueueUnit, getBossKey } from "../path/plan-units";
import { withoutRepeatedTitles } from "../path/repeated-titles";
import { orderExamLessons } from "./exam-order";
import { type LessonSubject, subjectsBySkill } from "./lesson-subject";
import { type PathItem, getItemKey } from "./path-item";
import { putOpeningFirst } from "./start-lesson";
import { type TeachingInput, buildTeachingQueue } from "./teaching-queue";

export type BuildPathInput = Omit<TeachingInput, "items"> & {
  bases?: readonly Pick<PlanBase, "choices" | "known" | "skillId">[];
  heldLessonIds?: ReadonlySet<string>;
  items: readonly ExistingPlanItem[];
  openSetKeys?: ReadonlySet<string>;
  quickLessons?: Parameters<typeof withBaseChoices>[0]["input"]["quickLessons"];
  unitCallMinutes?: number;
};

export type BuiltPathItem = PathItem & Pick<PlanItem, "completedAt" | "facts">;
export type BuiltPath = {
  graph: PlanGraph;
  items: BuiltPathItem[];
  phases: (PlanGraph["phases"][number] & { kind: "learn" })[];
  settings: BuildPathInput["settings"];
};

function readSavedItems(input: BuildPathInput): BuiltPathItem[] {
  return input.items.flatMap((item) => {
    const {
      chapterId,
      completedAt,
      id,
      kind,
      lessonId,
      phase,
      skillId,
      titleSnapshot: title,
    } = item;

    const unitCall = readUnitCallFact(item.facts);

    if (kind === "checkpoint" && !unitCall) {
      return [];
    }

    const identity = { chapterId, id, kind, lessonId, phase, skillId };
    const held = lessonId !== null && input.heldLessonIds?.has(lessonId);
    const saved = item.status === "skipped" ? "todo" : item.status;
    const status = held && !isWorkFinished(saved) ? "skipped" : saved;

    return [
      {
        ...identity,
        completedAt,
        facts: unitCall ? { unitCall } : (item.facts ?? null),
        key: getItemKey(identity),
        lessons: item.lessons ?? null,
        status,
        title,
      },
    ];
  });
}

function toItem({
  unit,
  saved,
  subjects,
}: {
  unit: QueueUnit;
  saved: ReadonlyMap<string, BuiltPathItem>;
  subjects: ReadonlyMap<string, LessonSubject>;
}): BuiltPathItem {
  const { chapterId, key, kind, lessonId, phase, skillId, title } = unit;
  const previous = saved.get(key);
  const subject = skillId ? subjects.get(skillId) : undefined;
  const finished = previous && isWorkFinished(previous.status);

  return {
    chapterId,
    completedAt: previous?.completedAt ?? null,
    facts: (finished && previous.facts) || (subject ? { subject } : null),
    id: previous?.id ?? null,
    key,
    kind,
    lessonId,
    lessons: finished ? previous.lessons : (unit.lessons ?? null),
    phase,
    skillId,
    status: previous?.status ?? "todo",
    title,
  };
}

function withPhaseEvents({
  graph,
  items,
  previous,
  unitCallMinutes,
}: {
  graph: PlanGraph;
  items: readonly BuiltPathItem[];
  previous: ReadonlyMap<string, BuiltPathItem>;
  unitCallMinutes?: number;
}): BuiltPathItem[] {
  const lastInPhase = new Map<number, BuiltPathItem>();
  const lastInChapter = new Map<string, BuiltPathItem>();

  items.forEach((item) => {
    if (item.status !== "skipped") {
      lastInPhase.set(item.phase, item);
    }

    if (item.chapterId && item.status !== "skipped" && item.status !== "testedOut") {
      lastInChapter.set(item.chapterId, item);
    }
  });

  return items.flatMap((item) => {
    const last = lastInPhase.get(item.phase) === item;
    const { chapterId, phase } = item;

    if (last) {
      const key = getBossKey(phase);

      return [
        item,
        previous.get(key) ?? {
          chapterId: null,
          completedAt: null,
          facts: null,
          id: null,
          key,
          kind: "boss",
          lessonId: null,
          lessons: null,
          phase,
          skillId: null,
          status: "todo",
          title: graph.phases[phase]?.name ?? "",
        },
      ];
    }

    if (unitCallMinutes && chapterId && lastInChapter.get(chapterId) === item) {
      const key = getUnitCallKey(chapterId);

      return [
        item,
        previous.get(key) ?? {
          chapterId,
          completedAt: null,
          facts: { unitCall: { minutes: unitCallMinutes } },
          id: null,
          key,
          kind: "checkpoint",
          lessonId: null,
          lessons: null,
          phase,
          skillId: null,
          status: "todo",
          title: "",
        },
      ];
    }

    return [item];
  });
}

function keepOpenItems({
  built,
  open,
  saved,
}: {
  built: BuiltPathItem[];
  open: ReadonlySet<string>;
  saved: readonly BuiltPathItem[];
}): BuiltPathItem[] {
  const found = new Map(built.map((item) => [item.key, item]));
  const held = new Set(saved.filter((item) => open.has(item.key)).map((item) => item.key));
  const remaining = built.filter((item) => !held.has(item.key));

  saved.forEach((item, index) => {
    if (held.has(item.key)) {
      const current = found.get(item.key) ?? item;
      remaining.splice(index, 0, { ...current, phase: item.phase });
    }
  });

  return remaining;
}

function buildTeaching(input: BuildPathInput, saved: readonly BuiltPathItem[]): BuiltPathItem[] {
  const isExam = input.goal.kind === "exam";
  const selected = withBaseChoices({ choices: getKeptBaseChoices(input), input });
  const choices = input.settings.chapterLessons ?? [];
  const included = new Set(choices.flatMap((choice) => (choice.included ? choice.lessonIds : [])));

  const excluded = new Map(
    choices
      .filter((choice) => !choice.included)
      .map((choice) => [choice.chapterId, new Set(choice.lessonIds)]),
  );

  const additions = saved.filter(
    (item) => item.lessonId && item.status !== "skipped" && included.has(item.lessonId),
  );

  const chosenKeys = new Set(additions.map((item) => item.key));

  const finished = saved.filter(
    (item) => !chosenKeys.has(item.key) && (item.status === "done" || item.status === "testedOut"),
  );

  const held = (lessonId: string | null) => lessonId !== null && input.heldLessonIds?.has(lessonId);
  const previous = new Map(saved.map((item) => [item.key, item]));

  const { ordered, units, prerequisites } = buildTeachingQueue({
    examPriority: isExam,
    input: { ...selected, lessons: selected.lessons.filter((lesson) => !held(lesson.lessonId)) },
    preserveCourseOrder: !isExam,
  });

  const finishedIds = new Set(finished.map((item) => item.id));

  const unique = withoutRepeatedTitles({
    kept: input.items.filter((item) => finishedIds.has(item.id)),
    units,
  });

  const lessons = isExam
    ? orderExamLessons({ graph: input.graph, prerequisites, skills: ordered, units: unique })
    : unique;

  const subjects = subjectsBySkill(input.graph);

  const teach = putOpeningFirst({ lessonId: input.startLessonId, units: lessons })
    .filter(
      (unit) =>
        !chosenKeys.has(unit.key) &&
        !(unit.chapterId && unit.lessonId && excluded.get(unit.chapterId)?.has(unit.lessonId)),
    )
    .map((unit) => toItem({ saved: previous, subjects, unit }));

  const used = new Set(teach.map((item) => item.id));
  const retained = finished.filter((item) => LEARN_KINDS.has(item.kind) && !used.has(item.id));

  const orderedItems = [...retained, ...teach].toSorted((a, b) => a.phase - b.phase);

  for (const item of additions) {
    const index = orderedItems.findLastIndex((row) => row.chapterId === item.chapterId);
    const anchor = orderedItems[index];

    orderedItems.splice(anchor ? index + 1 : orderedItems.length, 0, {
      ...item,
      phase: anchor?.phase ?? orderedItems.at(-1)?.phase ?? 0,
    });
  }

  return orderedItems;
}

export function buildPath(input: BuildPathInput): BuiltPath {
  const saved = readSavedItems(input);
  const previous = new Map(saved.map((item) => [item.key, item]));

  const lessons =
    input.goal.kind === "explain" && input.graph.skills.length === 0
      ? saved.filter((item) => item.kind === "lesson" && item.status !== "skipped")
      : buildTeaching(input, saved);

  const events =
    input.goal.kind === "explain"
      ? lessons
      : withPhaseEvents({
          graph: input.graph,
          items: lessons,
          previous,
          unitCallMinutes: input.unitCallMinutes,
        });

  return {
    graph: input.graph,
    items: keepOpenItems({ built: events, open: input.openSetKeys ?? new Set(), saved }),
    phases: input.graph.phases.map((phase) => ({ ...phase, kind: "learn" })),
    settings: input.settings,
  };
}
