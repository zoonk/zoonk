import { type ConfirmedDataTable } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { type WrittenVisual, lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import { checkDrawnVisual, drawWrittenVisual } from "../quality/_utils/drawn-visuals";
import { type DataTables, findTable } from "../quality/_utils/table-cells";

type DrawnItem = { item: GeneratedItem; problems: string[]; table: ConfirmedDataTable | null };

/** A visual an earlier step already drew is checked against its table again instead of redrawn. */
function drawVisual({ tables, visual }: { tables: DataTables; visual: WrittenVisual }) {
  const stored = "drawnFrom" in visual ? lessonVisualSchema.safeParse(visual) : null;

  if (stored?.success && stored.data.kind !== "timeline" && stored.data.drawnFrom) {
    const found = findTable({ id: stored.data.drawnFrom.table, tables, what: "The chart" });

    return {
      problems: checkDrawnVisual({ tables, visual: stored.data }),
      table: found.ok ? found.table : null,
      visual: stored.data,
    };
  }

  return drawWrittenVisual({ tables, visual });
}

/**
 * Fills a question's chart or plot from the `DATA` table it names, before its key is checked and
 * again before it's stored. A question whose visual can't be drawn carries the problems and is
 * dropped by the item checks' callers.
 */
export function drawItemVisual({
  item,
  tables,
}: {
  item: GeneratedItem;
  tables: DataTables;
}): DrawnItem {
  if (!("visual" in item) || !item.visual) {
    return { item, problems: [], table: null };
  }

  const drawn = drawVisual({ tables, visual: item.visual });

  return {
    item: drawn.visual ? { ...item, visual: drawn.visual } : item,
    problems: drawn.problems,
    table: drawn.table,
  };
}

/**
 * Internal workflow bridge: the written questions whose visuals could be drawn, drawn, so the blind
 * key check solves each one from the chart a learner will see. `createItems` checks them again.
 */
export function drawGeneratedItems({
  items,
  tables,
}: {
  items: readonly GeneratedItem[];
  tables: DataTables;
}): GeneratedItem[] {
  return items.flatMap((item) => {
    const drawn = drawItemVisual({ item, tables });
    return drawn.problems.length === 0 ? [drawn.item] : [];
  });
}
