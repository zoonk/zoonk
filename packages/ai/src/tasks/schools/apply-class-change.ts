import { type ClassChange } from "./change-school-class";
import { type SchoolClass } from "./school-class-schema";

type Step = SchoolClass["steps"][number];
type RoomChange = SchoolClass["rooms"]["projector"][number];

/** Our prompts never want one, and models slip one in now and then. */
function withoutDashes<Value>(value: Value): Value {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only marks inside its texts change, so it's still a `Value`.
  return JSON.parse(JSON.stringify(value).replaceAll(/\s*—\s*/gu, ", ")) as Value;
}

/** What a room with more does belongs to a step, so it follows it, and leaves with it. */
function moveRoomChanges({
  changes,
  steps,
}: {
  changes: readonly RoomChange[];
  steps: ClassChange["steps"];
}): RoomChange[] {
  return changes.flatMap(({ change, step }) => {
    const index = steps.findIndex(({ was, words }) => was === step && words === null);
    return index === -1 ? [] : [{ change, step: index + 1 }];
  });
}

/** The class with what changed, or null when what came back isn't one. */
export function applyClassChange({
  change,
  given,
}: {
  change: ClassChange;
  given: SchoolClass;
}):
  | (Pick<ClassChange, "hasCheck" | "hasWorksheet"> & { minutes: number; plan: SchoolClass })
  | null {
  const used = change.steps.flatMap(({ was }) => was ?? []);

  const steps = change.steps.flatMap(({ minutes, was, words }): Step[] => {
    const old = was === null ? undefined : given.steps[was - 1];
    const kept = words ?? old;
    return kept && minutes > 0 ? [{ ...kept, minutes }] : [];
  });

  const isWhole = steps.length > 0 && steps.length === change.steps.length;

  if (!change.fits || !isWhole || new Set(used).size !== used.length) {
    return null;
  }

  return withoutDashes({
    hasCheck: change.hasCheck,
    hasWorksheet: change.hasWorksheet,
    minutes: steps.reduce((sum, step) => sum + step.minutes, 0),
    plan: {
      ...given,
      activity: change.activity ?? given.activity,
      ahead: change.ahead ?? given.ahead,
      behind: change.behind ?? given.behind,
      bring: change.bring ?? given.bring,
      goal: change.goal ?? given.goal,
      mistakes: change.mistakes ?? given.mistakes,
      rooms: {
        projector: moveRoomChanges({ changes: given.rooms.projector, steps: change.steps }),
        tablets: moveRoomChanges({ changes: given.rooms.tablets, steps: change.steps }),
      },
      steps,
    },
  });
}
