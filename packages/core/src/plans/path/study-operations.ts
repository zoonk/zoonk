import { type GoalKind } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { type PlanOperation } from "../plan-contract";
import { type BaseChoice, type PlanState } from "./plan-state";

type OperationResult = { error: "extraUnavailable" | "notExam" } | { state: PlanState };

const STUDY_KINDS: ReadonlySet<PlanOperation["kind"]> = new Set([
  "setBaseChoices",
  "setDifficultyBias",
  "setExtras",
  "setFullCourse",
  "setMockCadence",
  "setPractice",
  "setReview",
  "addMockTurns",
  "removeMockTurns",
  "setWrittenCadence",
]);

function setBaseChoices({
  choices,
  state,
}: {
  choices: readonly { choice: BaseChoice; skillId: string }[];
  state: PlanState;
}): PlanState {
  const named = new Set(choices.map((entry) => entry.skillId));
  const kept = state.settings.baseChoices.filter((entry) => !named.has(entry.skillId));

  const added = choices.flatMap(({ choice, skillId }) =>
    choice === "essential" ? [] : [{ choice, skillId }],
  );

  return { ...state, settings: { ...state.settings, baseChoices: [...kept, ...added] } };
}

function setExtras({
  goalKind,
  skillIds,
  state,
}: {
  goalKind: GoalKind;
  skillIds: readonly string[];
  state: PlanState;
}): OperationResult {
  if (goalKind !== "exam") {
    return { error: "notExam" };
  }

  const extras = [...new Set(skillIds)].toSorted();

  const known = new Set([
    ...(state.settings.extras ?? []),
    ...(state.graph.extraSkills ?? []).map((skill) => skill.skillId),
  ]);

  return extras.some((id) => !known.has(id))
    ? { error: "extraUnavailable" }
    : { state: { ...state, settings: { ...state.settings, extras } } };
}

/** A dated mock's id: one per day the learner named, so a day never gets a second. */
export function getMockTurnId({ day, from }: { day: number | null; from: string }): string {
  return getHashedUuid(`mockTurn:${from}:${day ?? 0}`);
}

/**
 * A day the learner named again replaces the turn it had, unless that one's sitting already started:
 * it keeps its place, and the day gets no second one.
 */
function addMockTurns({
  mocks,
  turns,
}: {
  mocks: PlanState["settings"]["mocks"];
  turns: readonly { day: number | null; from: string }[];
}): PlanState["settings"]["mocks"] {
  const named = new Set(turns.map((turn) => turn.from));
  const kept = mocks.turns.filter((turn) => !named.has(turn.from) || turn.blockId);
  const taken = new Set(kept.map((turn) => turn.from));

  const added = [...new Map(turns.map((turn) => [turn.from, turn])).values()]
    .filter((turn) => !taken.has(turn.from))
    .map(({ day, from }) => ({ day, from, id: getMockTurnId({ day, from }) }));

  return { ...mocks, turns: [...kept, ...added].toSorted((a, b) => a.from.localeCompare(b.from)) };
}

export type StudyOperation = Extract<
  PlanOperation,
  {
    kind:
      | "setBaseChoices"
      | "setDifficultyBias"
      | "setExtras"
      | "setFullCourse"
      | "setMockCadence"
      | "setPractice"
      | "setReview"
      | "addMockTurns"
      | "removeMockTurns"
      | "setWrittenCadence";
  }
>;

export function applyStudyOperation({
  goalKind,
  operation,
  state,
}: {
  goalKind: GoalKind;
  operation: StudyOperation;
  state: PlanState;
}): OperationResult {
  const withSettings = (settings: Partial<PlanState["settings"]>): OperationResult => ({
    state: { ...state, settings: { ...state.settings, ...settings } },
  });

  switch (operation.kind) {
    case "setPractice":
      return withSettings({ practice: { amount: operation.amount, until: operation.until } });
    case "setReview":
      return withSettings({ review: { off: operation.off, until: operation.until } });
    case "setMockCadence":
      return goalKind === "exam"
        ? withSettings({ mocks: { ...state.settings.mocks, cadence: operation.cadence } })
        : { error: "notExam" };
    case "addMockTurns":
      return goalKind === "exam"
        ? withSettings({
            mocks: addMockTurns({ mocks: state.settings.mocks, turns: operation.turns }),
          })
        : { error: "notExam" };
    case "removeMockTurns":
      return withSettings({
        mocks: {
          ...state.settings.mocks,
          turns: state.settings.mocks.turns.filter(
            (turn) => turn.blockId || !operation.froms.includes(turn.from),
          ),
        },
      });
    case "setDifficultyBias":
      return withSettings({ difficultyBias: operation.bias });
    case "setWrittenCadence":
      return withSettings({ writtenCadence: operation.cadence });
    case "setFullCourse":
      return goalKind === "exam"
        ? withSettings({ fullCourse: operation.fullCourse })
        : { error: "notExam" };
    case "setExtras":
      return setExtras({ goalKind, skillIds: operation.skillIds, state });
    case "setBaseChoices":
      return { state: setBaseChoices({ choices: operation.choices, state }) };
    default:
      return operation satisfies never;
  }
}

export function isStudyOperation(operation: PlanOperation): operation is StudyOperation {
  return STUDY_KINDS.has(operation.kind);
}
