"use client";

import { useGive } from "@/components/give/give";
import { type NamedThing } from "@/components/give/giving";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { takeCarriedGiving } from "./carried-giving";
import { type Part, type PartRow } from "./part-words";
import { useAskParts } from "./use-ask-parts";

/** One press, whatever the course still needs from the company: it's asked on the way to who gets it. */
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
  const { ask, sheet: question } = useAskParts({ company, part, rows, trainingId });

  const { press, sheet } = useGive({
    company,
    from: { take: (onReady) => ask(() => onReady(what)) },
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
      {question}
      {sheet}
    </>
  );
}
