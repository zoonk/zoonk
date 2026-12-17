import "server-only";
import { loadPathItems } from "../../plans/path/path-items";
import { listPathStages } from "../../plans/path/path-stages";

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

  return listPathStages(items ?? []).flatMap(({ complete, items: rows, number }) => {
    const lastDone = Math.max(...rows.map((item) => item.completedAt?.getTime() ?? 0));
    const inside = lastDone >= from.getTime() && lastDone < to.getTime();

    return complete && inside && number !== null ? [number] : [];
  });
}
