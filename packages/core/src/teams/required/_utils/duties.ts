import { addMonths } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import { listAsks } from "../../../requirements/list-asks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type CompanyPart } from "../company-part";
import { type ReadLaw } from "../law-reader";
import { type Coverage } from "./coverage";

type Ask = LawCard["asks"][number];
export type CompanyAsk = Extract<Ask, { by: "company" }>;

function isCompanyAsk(ask: Ask): ask is CompanyAsk {
  return ask.by === "company";
}

export const dutySchema = z.object({
  done: z
    .object({
      by: z.string().nullable(),
      how: z.enum(["record", "ticked"]),
      on: z.iso.date().nullable(),
    })
    .nullable(),
  id: z.string(),
});

type Duty = z.output<typeof dutySchema>;

export function listTickers({ ticks }: CompanyPart): string[] {
  return [...new Set(Object.values(ticks).map(({ byId }) => byId))];
}

export function findCompanyAsk({ asks }: LawCard, askId: string): CompanyAsk | undefined {
  const lines: readonly Ask[] = asks;
  return lines.filter((ask) => isCompanyAsk(ask)).find(({ id }) => id === askId);
}

export function isTickGood(
  { everyMonths }: CompanyAsk,
  { tick, today }: { tick: CompanyPart["ticks"][string]; today: Date },
): boolean {
  return !everyMonths || addMonths(new Date(tick.on), everyMonths) > today;
}

/**
 * What the company fills in for the course isn't here: the course's own page asks for it, and shows it once
 * it's said.
 */
export function listDuties({
  coverage: { all, done },
  law,
  names,
  part: { ticks },
  today,
}: {
  coverage: Pick<Coverage, "all" | "done">;
  /** Null for a course of the company's own, which has none. */
  law: ReadLaw | null;
  names: readonly { id: string; name: string }[];
  part: CompanyPart;
  today: Date;
}): Duty[] {
  const toDone = (ask: CompanyAsk): Duty["done"] => {
    if (ask.keptAs === "record" && all > 0 && done === all) {
      return { by: null, how: "record", on: null };
    }

    const tick = ticks[ask.id];

    return tick && isTickGood(ask, { tick, today })
      ? {
          by: names.find((person) => person.id === tick.byId)?.name ?? null,
          how: "ticked",
          on: tick.on,
        }
      : null;
  };

  return (law ? listAsks(law.card, law.reader) : [])
    .filter((ask) => isCompanyAsk(ask))
    .filter(({ keptAs }) => keptAs !== "part")
    .map((ask) => ({ done: toDone(ask), id: ask.id }));
}
