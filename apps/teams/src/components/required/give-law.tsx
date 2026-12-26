"use client";

import { useGive } from "@/components/give/give";
import { type NamedThing } from "@/components/give/giving";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { takeCarriedGiving } from "./carried-giving";
import { type Part, type PartRow } from "./part-words";
import { useAskParts } from "./use-ask-parts";

/** Who gets it comes first, as the button says, and what the course still needs from the company right after. */
export function GiveLaw({
  company,
  part,
  rows,
  today,
  trainingId,
  what,
}: {
  company: string;
  part: Part;
  rows: readonly PartRow[];
  today: Date;
  trainingId: string;
  what: NamedThing;
}) {
  const t = useExtracted();
  const { ask, left, sheet: question } = useAskParts({ company, part, rows, trainingId });

  const [isFilled, setIsFilled] = useState(false);

  // Once each was answered or left for later, what's left to press is who gets it.
  const fill = (onFilled?: () => void) =>
    ask(() => {
      setIsFilled(true);
      onFilled?.();
    });

  const { press, sheet } = useGive({
    company,
    from: { first: { ask: fill, left: isFilled ? 0 : left, sheet: question }, what },
    today,
  });

  const goOn = useEffectEvent(() => {
    if (takeCarriedGiving(trainingId)) {
      press();
    }
  });

  useEffect(() => goOn(), []);

  return (
    <>
      <EnterButton onClick={press}>
        {t({
          description:
            "A button. Opens who gets a course, a conversation to practice or a language.",
          message: "Give it to…",
        })}
      </EnterButton>
      {sheet}
    </>
  );
}
