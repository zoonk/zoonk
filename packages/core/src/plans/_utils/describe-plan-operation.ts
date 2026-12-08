import { type PlanOperation } from "../plan-contract";

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const CADENCES = {
  biweekly: "every other week",
  finalWeeks: "only in the final weeks",
  weekly: "every week",
} as const;

function list(items: readonly string[]): string {
  return items.join(", ");
}

function namePart({
  area,
  operation,
}: {
  area: string;
  operation: Extract<PlanOperation, { kind: "focusAreas" }>;
}): string {
  return operation.parts?.find((part) => part.area === area)?.name ?? area;
}

type AreaOperation = Extract<PlanOperation, { areas: string[] }>;

function hasAreas(operation: PlanOperation): operation is AreaOperation {
  return "areas" in operation;
}

function describeAreaOperation(operation: AreaOperation): string {
  switch (operation.kind) {
    case "focusAreas":
      return `more time and depth for ${list(operation.areas.map((area) => namePart({ area, operation })))}`;
    case "reduceAreas":
      return `less time for ${list(operation.areas)}`;
    case "skipAreas":
      return `${list(operation.areas)} left out of the plan`;
    case "restoreAreas":
      return `${list(operation.areas)} back in the plan`;
    case "setAreaStart":
      return operation.start === "pastBasics"
        ? `${list(operation.areas)} start past their basics`
        : `${list(operation.areas)} start from their basics again`;
    default:
      return operation satisfies never;
  }
}

function describeWeekdays(operation: Extract<PlanOperation, { kind: "setWeekdayMinutes" }>) {
  const days = list(operation.weekdays.map((weekday) => WEEKDAYS[weekday] ?? String(weekday)));

  return operation.minutes === 0
    ? `${days}: rest day, nothing planned`
    : `${days}: ${operation.minutes} minutes`;
}

type ChoiceOperation = Extract<
  PlanOperation,
  { kind: "setAim" | "setAudience" | "setBaseChoices" | "setFullCourse" | "setLanguageFocus" }
>;

function isChoiceOperation(operation: PlanOperation): operation is ChoiceOperation {
  return (
    operation.kind === "setAim" ||
    operation.kind === "setAudience" ||
    operation.kind === "setLanguageFocus" ||
    operation.kind === "setBaseChoices" ||
    operation.kind === "setFullCourse"
  );
}

function describeChoice(operation: ChoiceOperation): string {
  if (operation.kind === "setAim") {
    return `the course goes up to ${operation.aim}`;
  }

  if (operation.kind === "setAudience") {
    return `lessons written for a ${operation.audience} audience`;
  }

  if (operation.kind === "setLanguageFocus") {
    return operation.focus === "conversation"
      ? "the plan leans toward speaking with people"
      : "the plan gives every skill alike";
  }

  if (operation.kind === "setBaseChoices") {
    return "some prerequisites are studied another way";
  }

  return operation.fullCourse
    ? "everything is studied, what doesn't fit going on after the exam"
    : "the plan ends at the exam";
}

type NoticeOperation = Extract<
  PlanOperation,
  { kind: "deepenTopic" | "fitPhaseDates" | "followNotice" | "setExtras" | "setNoticeDate" }
>;

function isNoticeOperation(operation: PlanOperation): operation is NoticeOperation {
  return (
    operation.kind === "deepenTopic" ||
    operation.kind === "fitPhaseDates" ||
    operation.kind === "setExtras" ||
    operation.kind === "followNotice" ||
    operation.kind === "setNoticeDate"
  );
}

function describeNoticeOperation(operation: NoticeOperation): string {
  switch (operation.kind) {
    case "deepenTopic":
      return `more lessons on ${operation.objective}`;
    case "followNotice":
      return "the plan follows the exam notice";
    case "setNoticeDate":
      return `the exam date moves to ${operation.targetDate}`;
    case "setExtras":
      return operation.skillIds.length > 0
        ? "adds the optional exam strategy lessons"
        : "leaves the optional exam strategy lessons out";
    case "fitPhaseDates":
      return "the phase dates move so more lessons fit before the goal's date";
    default:
      return operation satisfies never;
  }
}

export function describePlanOperation(operation: PlanOperation): string {
  if (hasAreas(operation)) {
    return describeAreaOperation(operation);
  }

  if (isChoiceOperation(operation)) {
    return describeChoice(operation);
  }

  if (isNoticeOperation(operation)) {
    return describeNoticeOperation(operation);
  }

  switch (operation.kind) {
    case "setDailyMinutes":
      return `${operation.minutes} minutes a day`;
    case "setWeekdayMinutes":
      return describeWeekdays(operation);
    case "addLightWeek":
      return `a light week from ${operation.startDate}, at half the time`;
    case "moveWeeklyEvent":
      return `the weekly activity moves from ${operation.from} to ${operation.to}`;
    case "setTargetDate":
      return operation.targetDate
        ? `the date moves to ${operation.targetDate}`
        : "the date is removed";
    case "skipActivities":
      return `${list(operation.activities)} left out of lessons`;
    case "restoreActivities":
      return `${list(operation.activities)} back in lessons`;
    case "setPracticeBias":
      return operation.bias === "morePractice" ? "more practice" : "more explanation";
    case "setDifficultyBias":
      return `${operation.bias} lessons`;
    case "setWrittenCadence":
      return `the written test practiced ${CADENCES[operation.cadence]}`;
    case "addSkills":
      return `adds ${list(operation.skills.map((skill) => skill.name))}`;
    case "setTools":
      return "the tools the lessons use change";
    case "setExamChoice":
      return `${list(operation.subjects)} studied for ${operation.group}`;
    case "fitLessons":
      return "the lessons the learner's time fits by the date come in";
    default:
      return operation satisfies never;
  }
}
