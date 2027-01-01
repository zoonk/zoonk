"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardToPrint } from "@zoonk/print/print-cards";
import { useState } from "react";
import { CardsToPrint } from "../invite/invitation-cards";
import { type SeenClassKeys, useLoginCard } from "./use-login-card";

/** Prints the cards students log in with. `sheet` goes on the page. */
export function usePrintCards({ className, school, students }: SeenClassKeys) {
  const router = useRouter();
  const toCard = useLoginCard(students);
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);

  return {
    print: (made: readonly Parameters<typeof toCard>[0][]) =>
      setPrinting(made.map((one) => toCard(one))),
    sheet: (
      <CardsToPrint
        cards={printing}
        onDone={() => {
          setPrinting(null);
          router.refresh();
        }}
        school={school}
        title={className}
      />
    ),
  };
}
