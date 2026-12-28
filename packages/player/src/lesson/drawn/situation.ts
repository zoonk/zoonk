import { type DrawnBoardStep } from "../_utils/drawn-steps";

export type Situation = {
  ask: string;
  groupId: string;
  icon: string;
  id: string;
  text: string;
  why?: string;
};

export function getSituations({ drawn, items }: DrawnBoardStep["content"]["fields"]): Situation[] {
  return drawn.asks.flatMap(({ ask, icon, itemId }) => {
    const item = items.find(({ id }) => id === itemId);
    return item ? [{ ...item, ask, icon }] : [];
  });
}
