import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import {
  type Filter,
  type ItemSet,
  type ItemSetKind,
  type MediaAsset,
  type TransactionClient,
  and,
  not,
  or,
  prisma,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { toListeningSetView } from "../listening/listening-set-view";
import { toLearnerVisual } from "../quality/learner-visual";
import {
  getItemAudienceFilter,
  getPickFilter,
  getPublicItemFilter,
  hasPublicMaterial,
} from "./item-field";
import { parseItemSetContent } from "./item-set-content";
import { type ItemSetView } from "./item-set-view";
import { type QuestionBank } from "./question-bank";

export type ItemSetPick = {
  examBlueprintId: string | null;
  id: string;
  items: { id: string; skillId: string }[];
  kind: ItemSetKind;
  lastAnsweredAt: Date | null;
  skillIds: string[];
};

type PracticeSelection = {
  picks: readonly OptionSelect[];
  /** A due skill or claim can bring along other studied listening skills on the same recording. */
  recordingReview?: { skillIds: readonly string[]; todayStart: Date };
};

function getPracticeScope(
  target: Filter<"Item">,
  review: PracticeSelection["recordingReview"],
  userId: string | null,
): Filter<"Item"> {
  if (!review || !userId) {
    return target;
  }

  return (item, tools) =>
    or(
      target(item, tools),
      and(
        item.skill.some((skill) =>
          skill.learnerSkills.some((studied) =>
            and(
              or(studied.lastReviewedAt.isNull(), studied.lastReviewedAt.lt(review.todayStart)),
              studied.reps.gt(0),
              studied.userId.eq(userId),
            ),
          ),
        ),
        item.skillId.in([...review.skillIds]),
      ),
    );
}

export async function listItemSetsForSkills({
  bank,
  examBlueprintId,
  practice,
  skillIds,
  tx = prisma,
  userId,
}: {
  bank: QuestionBank;
  examBlueprintId: string | null;
  /** Practice asks only the matching questions. A boss needs the complete recording. */
  practice?: PracticeSelection;
  skillIds: readonly string[];
  tx?: TransactionClient;
  userId: string | null;
}): Promise<ItemSetPick[]> {
  if (skillIds.length === 0) {
    return [];
  }

  const onSkill: Filter<"Item"> = (item) => item.skillId.in([...skillIds]);
  const scope = getPracticeScope(onSkill, practice?.recordingReview, userId);

  const isAsked: Filter<"Item"> = (item, tools) =>
    and(
      getItemAudienceFilter({ bank, examBlueprintId, inSets: true, userId })(item, tools),
      ...(practice ? [scope(item, tools)] : []),
      ...(userId ? [] : [getPublicItemFilter()(item, tools)]),
    );

  const rows = await tx.orm.public.ItemSet.where((set) =>
    and(
      set.items.some(onSkill),
      ...(practice
        ? [
            set.items.none((item, tools) =>
              and(scope(item, tools), not(getPickFilter(practice.picks)(item, tools))),
            ),
          ]
        : []),
      ...(userId ? [] : [hasPublicMaterial(set)]),
      ...(practice?.recordingReview ? [set.kind.eq("audio")] : []),
      not(and(set.kind.eq("audio"), set.mediaAssetId.isNull())),
      or(
        set.examBlueprintId.isNull(),
        ...(examBlueprintId ? [set.examBlueprintId.eq(examBlueprintId)] : []),
      ),
    ),
  )
    .orderBy((set) => set.id.asc())
    .select("examBlueprintId", "id", "kind")
    .include("items", (items) =>
      items.combine({
        asked: items
          .where(isAsked)
          .orderBy((item) => item.setPosition.asc())
          .select("id", "skillId"),
        total: items.count(),
      }),
    )
    .all();

  const eligible = rows
    .filter(
      ({ items, kind }) =>
        items.asked.length > 0 &&
        (!practice || kind !== "audio" || items.asked.length === items.total),
    )
    .map((set) => ({ ...set, items: set.items.asked }));

  const itemIds = eligible.flatMap((set) => set.items.map((item) => item.id));

  const answers =
    userId && itemIds.length > 0
      ? await tx.orm.public.Attempt.where((attempt) =>
          and(attempt.itemId.in(itemIds), attempt.userId.eq(userId)),
        )
          .groupBy("itemId")
          .aggregate((attempts) => ({ lastAnsweredAt: attempts.max("answeredAt") }))
      : [];

  const lastAnswers = new Map(answers.map((answer) => [answer.itemId, answer.lastAnsweredAt]));

  return eligible
    .map((set) => {
      const answeredAt = set.items.flatMap((item) => lastAnswers.get(item.id) ?? []);

      return {
        examBlueprintId: set.examBlueprintId,
        id: set.id,
        items: set.items,
        kind: set.kind,
        lastAnsweredAt:
          answeredAt.length > 0 ? new Date(Math.max(...answeredAt.map(Number))) : null,
        skillIds: [...new Set(set.items.map((item) => item.skillId))],
      };
    })
    .toSorted((a, b) => Number(a.lastAnsweredAt ?? 0) - Number(b.lastAnsweredAt ?? 0));
}

type SetRow = Pick<ItemSet, "content" | "id" | "kind"> & {
  /** How many questions it has. */
  items: number;
  mediaAsset: Pick<MediaAsset, "durationMs" | "url"> | null;
};

function toStimulus({
  reveal,
  set,
}: {
  reveal: boolean;
  set: SetRow;
}): Omit<ItemSetView, "count" | "id" | "kind" | "position"> {
  const parsed = parseItemSetContent({ content: set.content, kind: set.kind });

  if (parsed.kind === "audio") {
    const listening = toListeningSetView({
      content: parsed.content,
      mediaAsset: set.mediaAsset,
      reveal,
    });

    return { listening, source: null, text: null, title: parsed.content.title, visual: null };
  }

  const visual = parsed.kind === "chart" ? toLearnerVisual(parsed.content.visual) : null;
  const { source, text, title } = parsed.content;

  return { listening: null, source, text, title, visual };
}

/** A recording's transcript is included only with `reveal`; malformed content is logged and omitted. */
export function toItemSetView({
  item,
  reveal = false,
}: {
  item: { set: SetRow | null; setPosition: number | null };
  reveal?: boolean;
}): ItemSetView | null {
  const { set } = item;

  if (!set) {
    return null;
  }

  try {
    return {
      ...toStimulus({ reveal, set }),
      count: set.items,
      id: set.id,
      kind: set.kind,
      position: item.setPosition ?? 0,
    };
  } catch (error) {
    reportFailure("Item set content doesn't match its kind", {
      error,
      tags: { "item-set.id": set.id },
    });

    return null;
  }
}
