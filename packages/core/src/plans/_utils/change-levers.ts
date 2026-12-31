import { type PathOperation } from "../path-plan-contract";
import { isPathOperation } from "../path/path-operations";
import { type StudyOperation, isStudyOperation } from "../path/study-operations";
import { NOTICE_SOURCE } from "../plan-change-contract";
import { type PlanOperation } from "../plan-contract";

/** Operations that each move one lever whatever they carry. */
const SINGLE_LEVERS = {
  addEasyRound: "easyRound",
  followNotice: "notice",
  setAim: "aim",
  setAudience: "audience",
  setLanguageFocus: "languageFocus",
} as const;

type SingleLeverOperation = Extract<PathOperation, { kind: keyof typeof SINGLE_LEVERS }>;

function isSingleLever(operation: PlanOperation): operation is SingleLeverOperation {
  return operation.kind in SINGLE_LEVERS;
}

function toStudyLevers(operation: StudyOperation): string[] {
  switch (operation.kind) {
    case "setPractice":
      return ["practice"];
    case "setReview":
      return ["review"];
    case "setMockCadence":
      return ["mockCadence"];
    case "addMockTurns":
      return operation.turns.map((turn) => `mockTurn:${turn.from}`);
    case "removeMockTurns":
      return operation.froms.map((from) => `mockTurn:${from}`);
    case "setDifficultyBias":
      return ["difficulty"];
    case "setWrittenCadence":
      return ["writtenCadence"];
    case "setExtras":
      return ["extras"];
    case "setFullCourse":
      return ["fullCourse"];
    case "setBaseChoices":
      return operation.choices.map((entry) => `base:${entry.skillId}`);
    default:
      return operation satisfies never;
  }
}

function toLevers(
  operation: PathOperation | Extract<PlanOperation, { kind: "setTargetDate" }>,
): string[] {
  if (isSingleLever(operation)) {
    return [SINGLE_LEVERS[operation.kind]];
  }

  if (isStudyOperation(operation)) {
    return toStudyLevers(operation);
  }

  switch (operation.kind) {
    case "setTargetDate":
    case "setNoticeDate":
      return ["date"];
    case "focusAreas":
    case "reduceAreas":
      return ["focus"];
    case "skipAreas":
    case "restoreAreas":
      return operation.areas.map((area) => `area:${area}`);
    case "setAreaStart":
      return operation.areas.map((area) => `areaStart:${area}`);
    case "skipActivities":
    case "restoreActivities":
      return operation.activities.map((activity) => `activity:${activity}`);
    case "deepenTopic":
      return [`deepen:${operation.skillId}`];
    case "moveChapters":
      return ["chapters"];
    case "addSkills":
      return operation.skills.map((skill) => `skill:${skill.skillId}`);
    case "setExamChoice":
      return [`examChoice:${operation.group}`];
    default:
      return operation satisfies never;
  }
}

export function getChangeLevers({
  operations,
  source,
}: {
  operations: readonly PlanOperation[];
  source: string;
}): ReadonlySet<string> {
  return new Set([
    ...(source === NOTICE_SOURCE ? ["notice"] : []),
    ...operations
      .filter(
        (operation) => isPathOperation(operation, "exam") || operation.kind === "setTargetDate",
      )
      .flatMap((operation) => toLevers(operation)),
  ]);
}

export function replacesProposal({
  newer,
  waiting,
}: {
  newer: ReadonlySet<string>;
  waiting: ReadonlySet<string>;
}): boolean {
  return [...waiting].some((lever) => newer.has(lever));
}
