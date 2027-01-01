import { type ChapterMoves, moveChapters } from "./chapter-moves";
import { type ChapterLesson, type ChapterOrder, type CourseOrder } from "./chapter-turns";
import { type Slice } from "./cut-visits";
import { cutExamSections } from "./exam-stages";
import { type OpenStage, fillOpenStage } from "./fill-open-stage";
import { type CutStage, type PathSection, cutLevels, keepStages } from "./keep-stages";
import { type SavedStop } from "./opening-chapters";
import { orderFromFirst } from "./order-from-first";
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
  openStage?: OpenStage | null;
  saved: readonly SavedStop[];
  prerequisites: ReadonlyMap<string, readonly string[]>;
  order: ChapterOrder;
  maxStage?: number;
  /** The chapters the learner moved, which wait for nothing they build on. */
  chapterMoves?: ChapterMoves;
  coursePlaces?: ReadonlyMap<string, number>;
  studiedSkillIds?: ReadonlySet<string>;
};

function buildSections<Item extends ChapterLesson>({
  chapterMoves,
  coursePlaces,
  groups,
  items,
  oneFight = false,
  openingKey,
  openStage = null,
  order,
  prerequisites,
  saved,
  studiedSkillIds,
}: Omit<StageInput<Item>, "order"> & {
  groups: readonly SavedGroup[];
  order: CourseOrder;
}): PathSection<Item>[] {
  const begun = groups.filter((group) => group.begun);
  const fixed = new Set(begun.flatMap((group) => group.stages.map((stage) => stage.id)));
  const first = items.find((item) => item.key === openingKey);

  const { ahead, items: ordered } = moveChapters({
    chapterMoves,
    items: orderFromFirst({
      coursePlaces,
      first,
      items,
      order,
      prerequisites,
      saved: { fixed, stops: saved },
      studiedSkillIds,
    }),
    started: new Set(saved.flatMap((stop) => (stop.started ? [stop.key] : []))),
  });

  // A company's lessons can come after someone started the first, so its few stages are cut again.
  if (oneFight || begun.length === 0) {
    return [{ group: null, stages: cutLevels(ordered, { opens: true }) }];
  }

  const sections = keepStages({
    ahead,
    groups,
    items: ordered,
    opening: ahead.size > 0 ? null : (first?.key ?? null),
    prerequisites,
    saved,
    studiedSkillIds,
  });

  return openStage ? fillOpenStage({ openStage, sections }) : sections;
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
  const isExam = order.kind === "exam";

  const sections = isExam
    ? cutExamSections({
        ...input,
        first: items.find((item) => item.key === input.openingKey),
        groups: savedGroups,
        order,
      })
    : buildSections({ ...input, groups: savedGroups, order });

  const groups = listGroups({ isExam, kind, oneFight, savedGroups, sections });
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
