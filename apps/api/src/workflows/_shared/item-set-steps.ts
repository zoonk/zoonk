import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkItemSetKeys } from "@zoonk/core/library/items/check-item-set-keys";
import {
  type ItemSetToStore,
  type WrittenSetItem,
  createItemSet,
} from "@zoonk/core/library/items/create-item-set";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";

async function checkItemSetKeysStep({
  wait,
  ...input
}: {
  analytics: AiGenerationContext;
  set: ItemSetToStore<WrittenSetItem>;
  /** What the set was written from. */
  sources?: ItemSources;
  wait: CallWait;
}): Promise<ItemSetToStore> {
  "use step";

  return checkItemSetKeys({ ...input, serviceTier: chooseServiceTier({ wait }) });
}

async function storeItemSetStep(set: ItemSetToStore): Promise<string | null> {
  "use step";

  const stored = await createItemSet(set);
  return stored?.id ?? null;
}

export async function storeKeyCheckedItemSet({
  set,
  ...input
}: {
  analytics: AiGenerationContext;
  set: ItemSetToStore<WrittenSetItem> | null;
  sources?: ItemSources;
  wait: CallWait;
}): Promise<string | null> {
  if (!set) {
    return null;
  }

  return storeItemSetStep(await checkItemSetKeysStep({ ...input, set }));
}
