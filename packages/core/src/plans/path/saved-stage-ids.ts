import { type PlanItem } from "@zoonk/db";
import { readPlanItemFacts } from "../_utils/plan-item-facts";
import { LESSONS_PER_STAGE, balanceSizes, runsOf } from "./cut-visits";
import { isCloser } from "./path-item";
import { hasShortStages } from "./path-key";

type SavedRow = Pick<
  PlanItem,
  "chapterId" | "facts" | "id" | "kind" | "lessons" | "skillId" | "stage" | "stageId"
>;

type SavedSet<Row> = { fight: boolean; rows: Row[] };

function visitKey({ chapterId, id, skillId }: SavedRow): string {
  return chapterId ?? skillId ?? id;
}

/** A row stays whole, so a topic written longer than it was planned makes a longer set. */
function cutVisit<Row extends SavedRow>(visit: readonly Row[]): Row[][] {
  const sizes = balanceSizes(visit.reduce((total, row) => total + (row.lessons ?? 1), 0));
  const sets: Row[][] = [];
  const cursor = { left: 0 };

  for (const row of visit) {
    if (cursor.left <= 0) {
      cursor.left = sizes[sets.length] ?? LESSONS_PER_STAGE;
      sets.push([]);
    }

    sets.at(-1)?.push(row);
    cursor.left -= row.lessons ?? 1;
  }

  return sets;
}

function cutSets<Row extends SavedRow>(rows: readonly Row[]): SavedSet<Row>[] {
  const sets: SavedSet<Row>[] = [];

  for (const run of runsOf(rows, (row) => (isCloser(row) ? "closer" : visitKey(row)))) {
    const last = sets.at(-1);

    if (run[0] && !isCloser(run[0])) {
      sets.push(...cutVisit(run).map((own) => ({ fight: false, rows: own })));
    } else if (last) {
      last.rows.push(...run);
      last.fight ||= run.some((row) => row.kind === "boss");
    } else {
      sets.push({ fight: run.some((row) => row.kind === "boss"), rows: [...run] });
    }
  }

  return sets;
}

/** An older plan's weekly challenge, which has no place on the path. */
export function isRetiredCheckpoint({ facts, kind }: Pick<PlanItem, "facts" | "kind">): boolean {
  const saved = kind === "checkpoint" ? readPlanItemFacts(facts) : null;
  return kind === "checkpoint" && !saved?.unitCall && !saved?.firstLessonKey;
}

/**
 * The ids of a path's stages for rows the release before `stage_id` wrote, which marked only the
 * `stage` that ended in a fight: a visit to a chapter was balanced into sets of up to four lessons.
 * The set a fight follows keeps the old id, which names the fight, or the last set without one.
 * The others take ids after the highest the plan ever gave. The migration that added the column
 * fills it by the same rule.
 */
function listOldStageIds({
  items,
  lastStage,
}: {
  items: readonly SavedRow[];
  lastStage: number;
}): ReadonlyMap<string, number> {
  const ids = new Map<string, number>();
  const cursor = { id: Math.max(lastStage, ...items.map((row) => row.stage ?? 0)) };

  for (const run of runsOf(items, (row) => row.stage)) {
    const stage = run[0]?.stage ?? null;
    const sets = stage === null ? [] : cutSets(run);
    const keeper = sets.findLast(({ fight }) => fight) ?? sets.at(-1);

    for (const set of sets) {
      cursor.id += Number(set !== keeper);
      set.rows.forEach((row) => ids.set(row.id, set === keeper ? (stage ?? 0) : cursor.id));
    }
  }

  return ids;
}

type WithoutOldStage<Row> = Omit<Row, "stage">;

/**
 * The one place that reads the old `stage`: every row of a plan with the stage it's in or follows.
 * A path saved by the release before `stage_id` can hold ids left from an earlier cut, so they're
 * worked out again.
 */
export function readStageIds<Row extends SavedRow>({
  inputsKey,
  items,
  lastStage,
}: {
  inputsKey: string | null;
  items: readonly Row[];
  lastStage: number;
}): WithoutOldStage<Row>[] {
  const old = hasShortStages(inputsKey)
    ? null
    : listOldStageIds({ items: items.filter((row) => !isRetiredCheckpoint(row)), lastStage });

  return items.map(({ stage, ...row }) =>
    old && stage !== null ? { ...row, stageId: old.get(row.id) ?? null } : row,
  );
}
