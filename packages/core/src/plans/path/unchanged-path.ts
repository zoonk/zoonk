import { isDeepStrictEqual } from "node:util";
import { type PlanContext } from "../_utils/plan-context";
import { type PlanOperation } from "../plan-contract";
import { type ComputedPath } from "./compute-path";
import { LEARN_KINDS } from "./plan-item-rules";

type Computed = Pick<ComputedPath, "inputsKey"> & {
  built: {
    items: readonly Pick<
      ComputedPath["built"]["items"][number],
      "key" | "kind" | "lessons" | "status"
    >[];
  };
};

/** Why a change that leaves the path as it was saves nothing; `alreadyIn` names one to explain. */
export type UnchangedPath = { reason?: "alreadyIn" };

function listKeys(computed: Computed) {
  return computed.built.items.map(({ key }) => key);
}

function listSizes(computed: Computed) {
  return computed.built.items.map(({ key, lessons }) => [key, lessons ?? 1]);
}

/** The lessons left to do, in order: all a move of chapters can change. */
function listOpenLessons(computed: Computed) {
  return computed.built.items.flatMap(({ key, kind, status }) =>
    status === "todo" && LEARN_KINDS.has(kind) ? [key] : [],
  );
}

/** Takes subjects out of the focus and adds none: the learner's to make even when nothing moves. */
function removesFocusOnly({
  focused,
  operations,
}: {
  focused: readonly string[];
  operations: readonly PlanOperation[];
}): boolean {
  const areas = operations.flatMap((operation) =>
    operation.kind === "focusAreas" ? operation.areas : [],
  );

  return areas.every((area) => focused.includes(area)) && areas.length < focused.length;
}

/**
 * Null when the change moves the path. A focus that moves no lesson already has its subjects as
 * early as the path can serve them, since a path holds every lesson, so it's `alreadyIn`.
 */
export function readUnchangedPath({
  after,
  before,
  context,
  operations,
}: {
  after: Computed;
  before: Computed;
  context: Pick<PlanContext, "state">;
  operations: readonly PlanOperation[];
}): UnchangedPath | null {
  const focused = context.state.settings.focusAreas;

  if (after.inputsKey === before.inputsKey) {
    return {};
  }

  const kinds = new Set(operations.map((operation) => operation.kind));

  if (kinds.size !== 1) {
    return null;
  }

  if (kinds.has("setAreaStart") && isDeepStrictEqual(listKeys(before), listKeys(after))) {
    return {};
  }

  if (
    kinds.has("moveChapters") &&
    isDeepStrictEqual(listOpenLessons(before), listOpenLessons(after))
  ) {
    return {};
  }

  const idleFocus =
    kinds.has("focusAreas") &&
    !removesFocusOnly({ focused, operations }) &&
    isDeepStrictEqual(listSizes(before), listSizes(after));

  return idleFocus ? { reason: "alreadyIn" } : null;
}
