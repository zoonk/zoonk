import { type ActivityRendererProps } from "../activity-renderer";

export type Slot = ActivityRendererProps<"slots">["content"]["fields"]["slots"][number];

export function selectedCard(slot: Slot, ids: readonly string[]) {
  return slot.cards.find((card) => ids.includes(card.id));
}
