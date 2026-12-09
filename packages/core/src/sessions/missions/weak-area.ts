import "server-only";
import { type Goal } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { loadPreparationInputs } from "../../preparation/_utils/load-preparation-inputs";
import { getAreaPreparations } from "../../preparation/area-preparation";
import { type MissionPick } from "./catalog";

/** Practice on the goal's weakest topic, which its own page starts. */
export async function weakAreaCandidate({
  goal,
  now,
  readPreparation,
}: {
  goal: Goal;
  now: Date;
  /** A GET's request-wide preparation; without it, preparation is read fresh. */
  readPreparation?: () => ReturnType<typeof loadPreparationInputs>;
}): Promise<MissionPick | null> {
  if (goal.kind === "language") {
    return null;
  }

  const inputs = readPreparation
    ? await readPreparation()
    : await loadPreparationInputs({ goal, goalId: goal.id, now, userId: goal.userId });

  const { areas, weakestAreaId } = getAreaPreparations({
    ...inputs,
    now,
    weekAgo: new Date(now.getTime() - MS_PER_WEEK),
  });

  const area = areas.find((entry) => entry.areaId === weakestAreaId && entry.needsPractice);

  return area
    ? {
        anchor: { areaId: area.areaId },
        detail: { areaTitle: area.title },
        kind: "weakSpot",
        opens: { areaId: area.areaId, kind: "areaPractice" },
        total: 1,
      }
    : null;
}
