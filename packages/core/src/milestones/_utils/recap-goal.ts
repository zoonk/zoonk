import "server-only";
import { loadPathItems } from "../../plans/path/path-items";
import { listStages } from "../../plans/path/stages";

export async function loadStagesCompleted({
  from,
  goalId,
  to,
}: {
  from: Date;
  goalId: string;
  to: Date;
}): Promise<number[]> {
  const items = await loadPathItems({ goalId });

  return listStages(items ?? []).flatMap(({ lessons, number, practice, state }) => {
    const rows = practice ? [...lessons, practice] : lessons;
    const lastDone = Math.max(...rows.map((item) => item.completedAt?.getTime() ?? 0));
    const inside = lastDone >= from.getTime() && lastDone < to.getTime();

    return state === "done" && inside && number !== null ? [number] : [];
  });
}
