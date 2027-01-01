import { useQuestionsFirst } from "@/components/required/use-questions-first";
import { type GiveChoices } from "./give-actions";
import { type Draft, type GiveFrom, type NamedThing, getProposedDay, toGiving } from "./giving";
import { getLawDueIn } from "./use-draft";
import { type Preview, getToldOn } from "./use-preview";

/** By when it is, and what the company still has to say first, whoever gets it. */
export function useTerms({
  choices,
  company,
  draft,
  from,
  preview,
  today,
  what: { law, thing },
}: {
  choices: GiveChoices | null;
  company: string;
  draft: Draft;
  from: GiveFrom;
  preview: Preview | null;
  today: Date;
  what: NamedThing;
}) {
  const toldOn = getToldOn({ choices, preview, today });
  const when = draft.when ?? { day: getProposedDay(toldOn), kind: "day" as const };

  return {
    ...useQuestionsFirst(company, from.first),
    giving: toGiving(draft, { from, thing, when }),
    lawDueIn: getLawDueIn({ draft, law }),
    toldOn,
    when,
  };
}
