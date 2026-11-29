import { type StepKind, type TransactionClient } from "@zoonk/db";
import { parseChoiceItem } from "../../../learner/_utils/choice-items";
import { ITEM_IMAGE_INCLUDE } from "../../../library/items/item-image";
import { ITEM_SET_INCLUDE } from "../../../library/items/item-sets";
import { refreshFixedMistakes } from "../../../mistakes/refresh-mistakes";
import { type StoredChange } from "../contract";
import { storedScreensSchema } from "../handlers/lesson-screens/schema";
import { findStoredHandler } from "../handlers/registry";

type FixedQuestions = {
  itemIds: string[];
  /** Each screen the fix changed, to the screen that now asks it: itself, or its new version. */
  screens: Map<string, string>;
  variantIds: string[];
};

function findFixedQuestions(changes: readonly StoredChange[]): FixedQuestions {
  const screens = new Map<string, string>();
  const itemIds = new Set<string>();
  const variantIds = new Set<string>();

  for (const change of changes) {
    // A lesson's new version retires every screen it had, so a mistake follows only the ones it kept.
    const newVersion = change.model === "Lesson" && change.op === "setScreens";

    if (newVersion) {
      const { after, proposal } = storedScreensSchema.parse(change);

      for (const [position, entry] of (proposal?.screens ?? []).entries()) {
        const next = after.screens[position];

        if ("id" in entry && next) {
          screens.set(entry.id, next.id);
        }
      }
    }

    const targets = findStoredHandler(change)
      .targets(change)
      .filter((target) => !newVersion || target.model === "Item");

    for (const target of targets) {
      if (target.model === "Step") {
        screens.set(target.id, target.id);
      } else if (target.model === "StepVariant") {
        variantIds.add(target.id);
      } else if (target.model === "Item" && target.part === "content") {
        itemIds.add(target.id);
      }
    }
  }

  return { itemIds: [...itemIds], screens, variantIds: [...variantIds] };
}

const SCREEN_SELECT = {
  content: true,
  id: true,
  kind: true,
  mediaAssetId: true,
  optionPictures: { orderBy: { optionId: "asc" }, select: { mediaAssetId: true, optionId: true } },
  variants: { select: { content: true, key: true } },
} as const;

type ScreenRow = {
  content: unknown;
  id: string;
  kind: StepKind;
  mediaAssetId: string | null;
  optionPictures: { mediaAssetId: string; optionId: string }[];
  variants: { content: unknown; key: string }[];
};

function readItems(tx: TransactionClient, ids: readonly string[]) {
  return tx.item.findMany({
    include: { ...ITEM_IMAGE_INCLUDE, ...ITEM_SET_INCLUDE },
    where: { id: { in: [...ids] } },
  });
}

function toScreenContent({ content, id, mediaAssetId, optionPictures, variants }: ScreenRow) {
  return {
    content,
    id,
    pictures: { mediaAssetId, optionPictures },
    variants: new Map(variants.map((variant) => [variant.key, variant.content])),
  };
}

/** Read before the fix applies: the questions as learners missed them, and where each will be asked. */
export async function readFixedQuestions(tx: TransactionClient, changes: readonly StoredChange[]) {
  const { itemIds, screens, variantIds } = findFixedQuestions(changes);

  const variants =
    variantIds.length > 0
      ? await tx.stepVariant.findMany({
          select: { stepId: true },
          where: { id: { in: variantIds } },
        })
      : [];

  const successors = new Map([
    ...variants.map(({ stepId }): [string, string] => [stepId, stepId]),
    ...screens,
  ]);

  const [steps, items] = await Promise.all([
    successors.size > 0
      ? tx.step.findMany({ select: SCREEN_SELECT, where: { id: { in: [...successors.keys()] } } })
      : [],
    itemIds.length > 0 ? readItems(tx, itemIds) : [],
  ]);

  return { items, steps, successors };
}

/** Run after the fix applies, in its transaction, so a learner never sees a copy the fix left behind. */
export async function refreshMistakesAfterFix(
  tx: TransactionClient,
  { items, steps, successors }: Awaited<ReturnType<typeof readFixedQuestions>>,
): Promise<void> {
  const [afterSteps, afterItems] = await Promise.all([
    steps.length > 0
      ? tx.step.findMany({ select: SCREEN_SELECT, where: { id: { in: [...successors.values()] } } })
      : [],
    items.length > 0
      ? readItems(
          tx,
          items.map(({ id }) => id),
        )
      : [],
  ]);

  const screens = steps.flatMap((before) => {
    const after = afterSteps.find(({ id }) => id === successors.get(before.id));

    return after?.kind === before.kind
      ? [{ after: toScreenContent(after), before: toScreenContent(before), kind: before.kind }]
      : [];
  });

  const fixedItems = items.flatMap((row) => {
    const before = parseChoiceItem(row);
    const afterRow = afterItems.find(({ id }) => id === row.id);
    const after = afterRow && !afterRow.retiredAt ? parseChoiceItem(afterRow) : null;
    return before && after ? [{ after, before }] : [];
  });

  await refreshFixedMistakes(tx, { items: fixedItems, screens });
}
