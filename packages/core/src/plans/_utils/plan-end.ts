import { type Goal, type PlanItem } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type PlanView } from "../plan-view-contract";
import { addDays, toIsoDate } from "../planner/plan-calendar";
import { LEARN_KINDS } from "../planner/plan-item-rules";
import { type ExistingPlanItem } from "../planner/plan-items";
import { type PlanPhase, type PlanSettings } from "../planner/plan-state";
import { countLessons } from "./stand-in-lessons";
import { getWorkProgress, isWorkFinished } from "./work-progress";

const EXAM_DAY_KINDS = new Set<PlanItem["kind"]>(["mock", "review"]);

type EndItem = Pick<PlanItem, "kind" | "status">;

type DatedEndItem = EndItem & Pick<PlanItem, "scheduledFor">;

type LeftItem = Pick<
  ExistingPlanItem,
  "chapterId" | "kind" | "lessonId" | "lessons" | "skillId" | "status"
>;

type EndPhase = Pick<PlanPhase, "challengeLeftOut" | "later">;

function hasLaterWork(phases: readonly EndPhase[] = []): boolean {
  return phases.some((phase) => phase.later);
}

type PlanEndInput = {
  phaseChallengesRequired?: boolean;
  goalKind: Goal["kind"];
  items: readonly DatedEndItem[];
  phases?: readonly EndPhase[];
  studiesPastTarget?: boolean;
  targetDate: Date | null;
  today: Date;
};

export const isTodo = (item: Pick<PlanItem, "status">) => getWorkProgress(item.status) === "todo";

const isSetAsideLesson = (item: EndItem) =>
  LEARN_KINDS.has(item.kind) && getWorkProgress(item.status) === "setAside";

export function hasPlanDeadline({
  studiesPastTarget = false,
  targetDate,
}: Pick<PlanEndInput, "studiesPastTarget" | "targetDate">): boolean {
  return targetDate !== null && !studiesPastTarget;
}

/** An exam plan studying the full course keeps going past its date, so only other dated plans have one. */
export function hasGoalPlanDeadline({
  goal,
  settings,
}: {
  goal: Pick<Goal, "kind" | "targetDate">;
  settings: Pick<PlanSettings, "fullCourse">;
}): boolean {
  return hasPlanDeadline({
    studiesPastTarget: goal.kind === "exam" && settings.fullCourse,
    targetDate: goal.targetDate,
  });
}

function isInLessonScope({ deadline, item }: { deadline: boolean; item: EndItem }): boolean {
  return LEARN_KINDS.has(item.kind) && (deadline || !isSetAsideLesson(item));
}

export function withinLessonScope<Item extends EndItem>({
  deadline,
  items,
}: {
  deadline: boolean;
  items: readonly Item[];
}): Item[] {
  return items.filter((item) => !LEARN_KINDS.has(item.kind) || isInLessonScope({ deadline, item }));
}

export function hasChallengeLeftOut({
  phaseChallengesRequired = true,
  phases = [],
}: {
  phaseChallengesRequired?: boolean;
  phases?: readonly EndPhase[];
}): boolean {
  return phaseChallengesRequired && phases.some((phase) => phase.challengeLeftOut);
}

function isClosingWorkLeft({
  phaseChallengesRequired = true,
  goalKind,
  item,
  targetDate,
  today,
}: {
  phaseChallengesRequired?: boolean;
  goalKind: Goal["kind"];
  item: DatedEndItem;
  targetDate: Date | null;
  today: Date | null;
}): boolean {
  if (item.kind === "boss") {
    return phaseChallengesRequired && isTodo(item);
  }

  if (goalKind !== "exam") {
    return false;
  }

  const past =
    targetDate !== null &&
    today !== null &&
    today.getTime() >= targetDate.getTime() &&
    item.scheduledFor !== null &&
    item.scheduledFor.getTime() < today.getTime();

  return EXAM_DAY_KINDS.has(item.kind) && isTodo(item) && !past;
}

type PlanOverInput = Omit<PlanEndInput, "targetDate" | "today"> & {
  targetDate?: Date | null;
  today?: Date | null;
};

function hasClosingWork({
  phaseChallengesRequired = true,
  goalKind,
  items,
  phases,
  targetDate = null,
  today = null,
}: PlanOverInput): boolean {
  return (
    hasLaterWork(phases) ||
    hasChallengeLeftOut({ phaseChallengesRequired, phases }) ||
    items.some((item) =>
      isClosingWorkLeft({ goalKind, item, phaseChallengesRequired, targetDate, today }),
    )
  );
}

export function isPlanOver(input: PlanOverInput): boolean {
  const learn = input.items.filter((item) => LEARN_KINDS.has(item.kind));

  return learn.length > 0 && !learn.some((item) => isTodo(item)) && !hasClosingWork(input);
}

export function isPlanFinished(input: PlanEndInput): boolean {
  return areLessonsFinished(input) && !hasClosingWork(input);
}

type PlanEndViewInput = Omit<PlanEndInput, "items"> & {
  items: readonly (DatedEndItem & Pick<PlanItem, "completedAt">)[];
  timeZone: string;
};

export function getPlanEnd(input: PlanEndViewInput): PlanView["end"] {
  if (!isPlanFinished(input)) {
    return null;
  }

  const { goalKind, items, phaseChallengesRequired = true, targetDate, timeZone } = input;
  const deadline = hasPlanDeadline(input);

  const required = items.filter(
    (item) =>
      isInLessonScope({ deadline, item }) ||
      (phaseChallengesRequired && item.kind === "boss") ||
      (goalKind === "exam" && EXAM_DAY_KINDS.has(item.kind)),
  );

  const days = required.map((item) => {
    if (isWorkFinished(item.status)) {
      return item.completedAt
        ? toIsoDate(getDateInTimeZone({ date: item.completedAt, timeZone }))
        : null;
    }

    if (isTodo(item) && targetDate && item.scheduledFor) {
      const expired = addDays(item.scheduledFor, 1);
      return toIsoDate(expired > targetDate ? expired : targetDate);
    }

    return null;
  });

  const finishedOn = days.every((day) => day !== null)
    ? (days.toSorted((first, second) => first.localeCompare(second)).at(-1) ?? null)
    : null;

  return { finishedOn, kind: "finished" };
}

export function areLessonsFinished({
  items,
  studiesPastTarget = false,
  targetDate,
}: Pick<PlanEndInput, "studiesPastTarget" | "targetDate"> & {
  items: readonly EndItem[];
}): boolean {
  const deadline = hasPlanDeadline({ studiesPastTarget, targetDate });
  const lessons = items.filter((item) => isInLessonScope({ deadline, item }));

  return lessons.length > 0 && lessons.every((item) => isWorkFinished(item.status));
}

export function countChallengesLeft(input: PlanEndInput): number {
  if (input.phaseChallengesRequired === false) {
    return 0;
  }

  const challenges = input.items.filter((item) => item.kind === "boss" && isTodo(item));
  const rest = input.items.filter((item) => item.kind !== "boss");

  return challenges.length > 0 &&
    !hasLaterWork(input.phases) &&
    isPlanFinished({ ...input, items: rest, phases: [] })
    ? challenges.length
    : 0;
}

export function countLessonsLeft(items: readonly LeftItem[]): number {
  return countLessons(
    items.filter((item) => LEARN_KINDS.has(item.kind) && (isTodo(item) || isSetAsideLesson(item))),
  );
}

/** `today` and `targetDate` are UTC-midnight labels of the learner's days. */
export function isDateReached({
  studiesPastTarget,
  targetDate,
  today,
}: {
  studiesPastTarget: boolean;
  targetDate: Date | null;
  today: Date;
}): boolean {
  return !studiesPastTarget && targetDate !== null && today.getTime() >= targetDate.getTime();
}
