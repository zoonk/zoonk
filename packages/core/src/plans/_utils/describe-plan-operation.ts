import { LESSONS_BETWEEN_ESSAYS } from "../../stops/_utils/due-long-task";
import { type PathOperation } from "../path-plan-contract";

const CADENCES = {
  biweekly: `about every ${LESSONS_BETWEEN_ESSAYS.biweekly} lessons`,
  finalWeeks: "only in the final weeks",
  weekly: `about every ${LESSONS_BETWEEN_ESSAYS.weekly} lessons`,
} as const;

function list(items: readonly string[]): string {
  return items.join(", ");
}

function namePart({
  area,
  operation,
}: {
  area: string;
  operation: Extract<PathOperation, { kind: "focusAreas" }>;
}): string {
  return operation.parts?.find((part) => part.area === area)?.name ?? area;
}

type AreaOperation = Extract<PathOperation, { areas: string[] }>;

function hasAreas(operation: PathOperation): operation is AreaOperation {
  return "areas" in operation;
}

function describeAreaOperation(operation: AreaOperation): string {
  switch (operation.kind) {
    case "focusAreas":
      return `more depth for ${list(operation.areas.map((area) => namePart({ area, operation })))}`;
    case "reduceAreas":
      return `less depth for ${list(operation.areas)}`;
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

type ChoiceOperation = Extract<
  PathOperation,
  { kind: "setAim" | "setAudience" | "setBaseChoices" | "setFullCourse" | "setLanguageFocus" }
>;

function isChoiceOperation(operation: PathOperation): operation is ChoiceOperation {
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

  return operation.fullCourse ? "keep studying after the exam" : "finish with the exam";
}

const CHAPTER_PLACE_WORDS = {
  later: "later, at the end of its level",
  next: "next, before the other lessons to do",
  out: "out of the plan",
} as const;

type NoticeOperation = Extract<
  PathOperation,
  { kind: "deepenTopic" | "followNotice" | "setExtras" | "setNoticeDate" }
>;

function isNoticeOperation(operation: PathOperation): operation is NoticeOperation {
  return (
    operation.kind === "deepenTopic" ||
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
    default:
      return operation satisfies never;
  }
}

const MOCK_CADENCE_WORDS = {
  off: "no mock exams on their own",
  usual: "mock exams as usual",
  weekly: "a mock exam every week",
} as const;

export function describePlanOperation(operation: PathOperation): string {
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
    case "setTargetDate":
      return `the exam date moves to ${operation.targetDate}`;
    case "skipActivities":
      return `${list(operation.activities)} left out of lessons`;
    case "restoreActivities":
      return `${list(operation.activities)} back in lessons`;
    case "setPractice":
      return "a choice about practice stops, which plans no longer have";
    case "setReview":
      return `${operation.off ? "no daily review" : "the daily review back"}${operation.until ? ` through ${operation.until}` : ""}`;
    case "setMockCadence":
      return MOCK_CADENCE_WORDS[operation.cadence];
    case "addMockTurns":
      return `a full mock exam on ${list(operation.turns.map((turn) => turn.from))}`;
    case "removeMockTurns":
      return `no full mock exam on ${list(operation.froms)}`;
    case "setDifficultyBias":
      return `${operation.bias} lessons`;
    case "setWrittenCadence":
      return `the written test practiced ${CADENCES[operation.cadence]}`;
    case "addEasyRound":
      return `a short easy round over "${operation.title}" next, only recognizing and repeating`;
    case "moveChapters":
      return operation.moves
        .map(({ title, to }) => `"${title}" ${CHAPTER_PLACE_WORDS[to]}`)
        .join(", ");
    case "addSkills":
      return `adds ${list(operation.skills.map((skill) => skill.name))}`;
    case "setExamChoice":
      return `${list(operation.subjects)} studied for ${operation.group}`;
    default:
      return operation satisfies never;
  }
}
