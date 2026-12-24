import { repeatUntil } from "../_shared/repeat-until";
import { movePeopleStep } from "./steps/move-people-step";

/** More than the longest list has, added or undone a hundred at a time. */
const MOST_LOTS = 500;

/** A step for each lot, so one that fails is tried again by itself and the ones before stay done. */
export async function movePeopleOfList({
  listId,
  organizationId,
}: {
  listId: string;
  organizationId: string;
}): Promise<void> {
  await repeatUntil({
    done: ({ isDone }) => isDone,
    run: () => movePeopleStep({ listId, organizationId }),
    times: MOST_LOTS,
  });
}
