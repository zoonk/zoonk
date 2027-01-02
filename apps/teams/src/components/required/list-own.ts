import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type Requirement } from "./part-words";

export type Ask = Extract<LawCard["asks"][number], { by: "company" }>;
export type Done = Requirement["duties"][number]["done"];
export type Duty = { ask: Ask; done: Done };

/** What a law asks of the company itself, each with whether it said it did it. */
export function listOwn(card: LawCard, duties: Requirement["duties"]): Duty[] {
  return card.asks.flatMap((ask) => {
    const duty = duties.find(({ id }) => id === ask.id);
    return duty && ask.by === "company" ? [{ ask, done: duty.done }] : [];
  });
}
