"use client";

import { useGive } from "@/components/give/give";
import { type NamedThing } from "@/components/give/giving";
import { useOpenByAddress } from "@/components/give/use-open-by-address";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { takeCarriedGiving } from "./carried-giving";
import { type Part, type PartRow } from "./part-words";

/** Who gets it comes first, as the button says, and what the course still needs from the company right after. */
export function GiveLaw({
  company,
  isMain,
  part,
  rows,
  today,
  trainingId,
  what,
}: {
  company: string;
  isMain: boolean;
  part: Part;
  rows: readonly PartRow[];
  today: Date;
  trainingId: string;
  what: NamedThing;
}) {
  const t = useExtracted();

  const { openOn, press } = useGive({
    company,
    from: { first: { part, rows, trainingId }, what },
    today,
  });

  useOpenByAddress(openOn, true);

  const goOn = useEffectEvent(() => {
    if (takeCarriedGiving(trainingId)) {
      press();
    }
  });

  useEffect(() => goOn(), []);

  const words = t({
    description: "A button. Opens who gets a course, a conversation to practice or a language.",
    message: "Give it to…",
  });

  return isMain ? (
    <EnterButton onClick={press}>{words}</EnterButton>
  ) : (
    <Button onClick={press} size="xl" variant="outline">
      {words}
    </Button>
  );
}
