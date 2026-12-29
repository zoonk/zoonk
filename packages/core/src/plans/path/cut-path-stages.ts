import { type ChapterLesson, type ChapterOrder, chapterKey } from "./chapter-turns";
import { type Slice } from "./cut-visits";
import { type CutStage, type PathSection, cutLevels, keepStages } from "./keep-stages";
import { type SavedStop, listOpeningChapters } from "./opening-chapters";
import { orderStageChapters } from "./order-stage-chapters";
import {
  type CutCloser,
  type CutGroup,
  closerFor,
  getCloserKind,
  listGroups,
} from "./path-closers";
import { type SavedGroup, isReached, listSavedGroups } from "./saved-groups";

export type PathStage<Item> = {
  closer: CutCloser | null;
  /** Null for a quick explanation, which has no stages. */
  id: number | null;
  items: Slice<Item>[];
};

type StageInput<Item> = {
  items: readonly Item[];
  /** A company's short plan: its fight comes once, at the end. */
  oneFight?: boolean;
  /** The goal's lesson 1, which the learner may already be playing: it opens the path. */
  openingKey?: string | null;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  order: ChapterOrder;
  maxStage?: number;
  studiedSkillIds?: ReadonlySet<string>;
};

function listOpening<Item extends ChapterLesson>({
  first,
  items,
  order,
  saved: { fixed, stops },
}: Pick<StageInput<Item>, "items" | "order"> & {
  first: Item | undefined;
  saved: { fixed: ReadonlySet<number>; stops: readonly SavedStop[] };
}) {
  if (first) {
    return [{ key: chapterKey(first), round: first.round }];
  }

  // Turns between subjects come out the same however far the learner is; following the chapters
  // they began would change whose turn is next.
  return order.kind === "mixed" ? [] : listOpeningChapters({ items, kept: fixed, saved: stops });
}

function orderFromFirst<Item extends ChapterLesson>({
  first,
  items,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: Pick<StageInput<Item>, "items" | "order" | "prerequisites" | "studiedSkillIds"> & {
  first: Item | undefined;
  saved: { fixed: ReadonlySet<number>; stops: readonly SavedStop[] };
}): Item[] {
  const opening = listOpening({ first, items, order, saved });
  const rest = items.filter((item) => item !== first);
  const input = { opening, order, prerequisites, studiedSkillIds };

  if (!first) {
    return orderStageChapters({ ...input, items });
  }

  if (order.kind !== "mixed") {
    return [first, ...orderStageChapters({ ...input, items: rest })];
  }

  // It counts in its subject's first set, so the next subject comes right after that set.
  const path = orderStageChapters({
    ...input,
    items: [first, ...rest],
    placed: new Set([first.key]),
  });

  return [first, ...path.filter((item) => item !== first)];
}

function buildSections<Item extends ChapterLesson>({
  groups,
  items,
  oneFight = false,
  openingKey,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: StageInput<Item> & { groups: readonly SavedGroup[] }): PathSection<Item>[] {
  const begun = groups.filter((group) => group.begun);
  const fixed = new Set(begun.flatMap((group) => group.stages.map((stage) => stage.id)));
  const first = items.find((item) => item.key === openingKey);

  const ordered = orderFromFirst({
    first,
    items,
    order,
    prerequisites,
    saved: { fixed, stops: saved },
    studiedSkillIds,
  });

  // A company's lessons can come after someone started the first, so its few stages are cut again.
  return oneFight || begun.length === 0
    ? [{ group: null, stages: cutLevels(ordered, { opens: true }) }]
    : keepStages({
        groups,
        items: ordered,
        opening: first?.key ?? null,
        prerequisites,
        saved,
        studiedSkillIds,
      });
}

/**
 * A stage keeps the id it had, by its first lesson, and a new one takes the next. A fight that
 * began is known by the id of the stage it follows, so the last stage of its group keeps that one.
 */
function nameStages<Item extends ChapterLesson>({
  groups,
  highest,
  saved,
}: {
  groups: readonly CutGroup<Item>[];
  highest: number;
  saved: readonly SavedStop[];
}): { ids: ReadonlyMap<CutStage<Item>, number>; maxStage: number } {
  const previous = new Map(saved.map((stop) => [stop.key, stop.stageId]));
  const ids = new Map<CutStage<Item>, number>();
  const taken = new Set<number>();
  const cursor = { id: highest };

  const give = (stage: CutStage<Item> | undefined, id: number | null | undefined) => {
    if (stage && id && !ids.has(stage) && !taken.has(id)) {
      ids.set(stage, id);
      taken.add(id);
    }
  };

  for (const { saved: closer, stages } of groups) {
    if (closer?.kind === "boss" && isReached(closer)) {
      give(stages.at(-1), closer.stageId);
    }
  }

  const stages = groups.flatMap((group) => group.stages);

  for (const stage of stages) {
    give(stage, stage.id);
  }

  for (const stage of stages) {
    give(stage, previous.get(stage.items[0]?.key ?? ""));

    if (!ids.has(stage)) {
      cursor.id += 1;
      give(stage, cursor.id);
    }
  }

  return { ids, maxStage: cursor.id };
}

export function cutPathStages<Item extends ChapterLesson>({
  maxStage = 0,
  ...input
}: StageInput<Item>): { maxStage: number; stages: PathStage<Item>[] } {
  const { items, oneFight = false, order, saved } = input;
  const highest = Math.max(maxStage, ...saved.map((item) => item.stageId ?? 0));
  const kind = getCloserKind(order);

  if (!kind) {
    const stages = items.length > 0 ? [{ closer: null, id: null, items: [...items] }] : [];
    return { maxStage: highest, stages };
  }

  const savedGroups = listSavedGroups(saved);
  const sections = buildSections({ ...input, groups: savedGroups });
  const groups = listGroups({ kind, oneFight, savedGroups, sections });
  const named = nameStages({ groups, highest, saved });

  return {
    maxStage: named.maxStage,
    stages: groups.flatMap(({ closes, saved: closer, stages }) =>
      stages.map((stage, index) => {
        const { items: lessons } = stage;
        const id = named.ids.get(stage) ?? 0;

        return {
          closer:
            closes && index === stages.length - 1
              ? closerFor({
                  covered: stages.flatMap((own) => own.items),
                  kind,
                  saved: closer?.kind === kind ? closer : null,
                  stage: { id, items: lessons },
                })
              : null,
          id,
          items: lessons,
        };
      }),
    ),
  };
}
