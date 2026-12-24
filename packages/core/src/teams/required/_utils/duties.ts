import { z } from "zod";
import { type RequirementFacts } from "../../../requirements/applies-to";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type CompanyPart } from "../company-part";
import { type Coverage } from "./coverage";
import { listAsks } from "./list-asks";

type Ask = LawCard["asks"][number];
export type CompanyAsk = Extract<Ask, { by: "company" }>;

export function isCompanyAsk(ask: Ask): ask is CompanyAsk {
  return ask.by === "company";
}

/** One of them, and what's behind it once it's done: something kept here, or somebody's tick that day. */
export const dutySchema = z.object({
  done: z
    .object({
      /** Who ticked it. Null for what's kept here, and for somebody whose name isn't there anymore. */
      by: z.string().nullable(),
      how: z.enum(["record", "ticked"]),
      on: z.iso.date().nullable(),
    })
    .nullable(),
  id: z.string(),
});

type Duty = z.output<typeof dutySchema>;

/** Who ticked what a law asks of the company itself, by the ids of those people. */
export function listTickers({ ticks }: CompanyPart): string[] {
  return [...new Set(Object.values(ticks).map(({ byId }) => byId))];
}

/**
 * What a law asks this company to do itself, and which of it is done, kept here or ticked by hand. What the company
 * fills in for the course isn't here: the course's own page asks for it, and shows it once it's said.
 */
export function listDuties({
  card,
  coverage: { all, done },
  facts,
  names,
  part: { ticks },
}: {
  /** Null for a course of the company's own, which no law asks anything about. */
  card: LawCard | null;
  coverage: Pick<Coverage, "all" | "done">;
  facts: RequirementFacts;
  names: readonly { id: string; name: string }[];
  part: CompanyPart;
}): Duty[] {
  const toDone = ({ id, keptAs }: CompanyAsk): Duty["done"] => {
    if (keptAs === "record" && all > 0 && done === all) {
      return { by: null, how: "record", on: null };
    }

    const tick = ticks[id];

    return tick
      ? {
          by: names.find((person) => person.id === tick.byId)?.name ?? null,
          how: "ticked",
          on: tick.on,
        }
      : null;
  };

  return (card ? listAsks(card, facts) : [])
    .filter((ask) => isCompanyAsk(ask))
    .filter(({ keptAs }) => keptAs !== "part")
    .map((ask) => ({ done: toDone(ask), id: ask.id }));
}
