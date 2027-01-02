import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type GeneratedItem, type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { checkItemKeys } from "@zoonk/core/library/items/check-item-keys";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";

export async function checkItemKeysStep<Item extends GeneratedItem>({
  wait,
  ...input
}: {
  analytics: AiGenerationContext;
  items: Item[];
  language: string;
  heldFor?: "mock" | "test" | null;
  optionCount?: number | null;
  optionLanguage?: string | null;
  select?: OptionSelect;
  /** What the items were written from. */
  sources?: ItemSources;
  wait: CallWait;
}) {
  "use step";

  return checkItemKeys({ ...input, serviceTier: chooseServiceTier({ wait }) });
}
