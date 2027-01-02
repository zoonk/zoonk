import { countOnPlan } from "@/components/billing/count-on-plan";
import { StartPaying } from "@/components/billing/start-paying";
import { type Offer } from "@/lib/billing";
import { getGivePath } from "@/lib/give-paths";
import { useState } from "react";
import { type Giving, type Thing } from "./giving";

/** Where they come back to from paying. A language has no page of its own here, so its bill opens. */
function toPage(thing: Thing, to: Giving["to"] | undefined): string | undefined {
  return thing.kind === "training" || thing.kind === "situation"
    ? getGivePath(thing, to)
    : undefined;
}

/** What a company with no plan is asked in place of giving anything. Whoever doesn't answer for its bill has no offer. */
export function usePlanFirst({
  added = 0,
  company,
  offer,
  thing,
}: {
  /** Whoever isn't at the company yet. */
  added?: number;
  company: string;
  offer: Offer | null;
  thing: Thing;
}) {
  const [isPaying, setIsPaying] = useState(false);
  const [picked, setPicked] = useState<Giving["to"]>();

  return {
    plan: offer && (
      <StartPaying
        company={company}
        offer={offer}
        onOpenChange={setIsPaying}
        open={isPaying}
        page={toPage(thing, picked)}
        people={countOnPlan(offer, added)}
      />
    ),
    /** `to`: whoever it's for, who are picked already once they come back. */
    planFirst: (give: () => void, to?: Giving["to"]) => {
      if (offer?.isPaying === false) {
        setPicked(to);
        setIsPaying(true);
      } else {
        give();
      }
    },
  };
}
