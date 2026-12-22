import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import {
  type ItemSet,
  type ItemSetKind,
  type MediaAsset,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { toListeningSetView } from "../listening/listening-set-view";
import { toLearnerVisual } from "../quality/learner-visual";
import {
  getItemAudienceFilter,
  getPickFilter,
  getPublicItemFilter,
  getPublicMaterialFilters,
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
  target: { skillId: { in: string[] } },
  review: PracticeSelection["recordingReview"],
  userId: string | null,
) {
  if (!review || !userId) {
    return target;
  }

  return {
    OR: [
      target,
      {
        skill: {
          learnerSkills: {
            some: {
              OR: [{ lastReviewedAt: null }, { lastReviewedAt: { lt: review.todayStart } }],
              reps: { gt: 0 },
              userId,
            },
          },
        },
        skillId: { in: [...review.skillIds] },
      },
    ],
  };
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

  const onSkill = { skillId: { in: [...skillIds] } };

  const scope = getPracticeScope(onSkill, practice?.recordingReview, userId);

  const sets = await tx.itemSet.findMany({
    include: {
      _count: { select: { items: true } },
      items: {
        orderBy: { setPosition: "asc" },
        select: { id: true, skillId: true },
        where: {
          AND: [
            ...(practice ? [scope] : []),
            getItemAudienceFilter({ bank, examBlueprintId, inSets: true, userId }),
            ...(userId ? [] : [getPublicItemFilter()]),
          ],
        },
      },
    },
    orderBy: { id: "asc" },
    where: {
      AND: [
        { items: { some: onSkill } },
        ...(practice
          ? [{ items: { none: { ...scope, NOT: getPickFilter(practice.picks) } } }]
          : []),
        ...(userId ? [] : getPublicMaterialFilters()),
      ],
      NOT: { kind: "audio", mediaAssetId: null },
      OR: [{ examBlueprintId: null }, ...(examBlueprintId ? [{ examBlueprintId }] : [])],
      kind: practice?.recordingReview ? "audio" : undefined,
    },
  });

  const eligible = sets.filter(
    (set) =>
      set.items.length > 0 &&
      (!practice || set.kind !== "audio" || set.items.length === set._count.items),
  );

  const itemIds = eligible.flatMap((set) => set.items.map((item) => item.id));

  const answers =
    userId && itemIds.length > 0
      ? await tx.attempt.groupBy({
          _max: { answeredAt: true },
          by: ["itemId"],
          where: { itemId: { in: itemIds }, userId },
        })
      : [];

  const lastAnswers = new Map(answers.map((answer) => [answer.itemId, answer._max.answeredAt]));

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

export const ITEM_SET_INCLUDE = {
  set: {
    include: {
      _count: { select: { items: true } },
      mediaAsset: { select: { durationMs: true, url: true } },
    },
  },
} as const;

type SetRow = ItemSet & {
  _count: { items: number };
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
      count: set._count.items,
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
