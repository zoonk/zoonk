import { type Road, type StageCloser } from "@zoonk/core/plans/stage-contract";
import { type RoadStage } from "./road-places";

const STAGE_STATE = { current: "now", done: "done", todo: "ahead" } as const;

/** One put off is still there to win, so it isn't faded as a beaten one is. */
const CLOSER_STATE = { ...STAGE_STATE, skipped: "ahead" } as const satisfies Record<
  StageCloser["state"],
  RoadStage["state"]
>;

/** A goal's road as the API sends it, as the road draws it. */
export function toRoadStages({ stages }: Pick<Road, "stages">): RoadStage[] {
  return stages.map(({ closer, id, known, number, state, title }) => ({
    closer: closer && {
      kind: closer.kind,
      planItemId: closer.planItemId,
      state: CLOSER_STATE[closer.state],
    },
    id,
    known,
    number,
    state: STAGE_STATE[state],
    title,
  }));
}
