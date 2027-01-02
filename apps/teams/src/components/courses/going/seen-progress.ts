import { type WorkState } from "@zoonk/core/teams/results/_utils/work-state";
import { type seeProgress } from "@zoonk/core/teams/results/see-progress";
import { type FaceState } from "@zoonk/learn/_components/person-face";
import { type z } from "zod";

/** More than these are bars by team, as core counts them. */
export const MOST_SEEN = 30;

export type SeenProgress = z.output<typeof seeProgress.output>;

export const FACE_STATES: Record<WorkState, FaceState | undefined> = {
  done: "done",
  notYet: undefined,
  started: "underWay",
};

function firstOf(name: string): string {
  return name.split(" ")[0] ?? name;
}

/** The name people call each other by. Two of the same first name keep both. */
export function toShortNames(people: readonly { id: string; name: string }[]): Map<string, string> {
  const same = Map.groupBy(people, ({ name }) => firstOf(name));

  return new Map(
    people.map(({ id, name }) => [
      id,
      (same.get(firstOf(name))?.length ?? 0) > 1 ? name : firstOf(name),
    ]),
  );
}
