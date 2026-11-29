import { type StoredChange } from "../contract";
import { storedScreensSchema } from "../handlers/lesson-screens/schema";
import { findStoredHandler } from "../handlers/registry";

export type FixedQuestions = {
  itemIds: string[];
  /** Each screen the fix changed, to the screen that now asks it: itself, or its new version. */
  screens: Map<string, string>;
  variantIds: string[];
};

export function findFixedQuestions(changes: readonly StoredChange[]): FixedQuestions {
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

export function fixesQuestions({ itemIds, screens, variantIds }: FixedQuestions): boolean {
  return itemIds.length > 0 || screens.size > 0 || variantIds.length > 0;
}
