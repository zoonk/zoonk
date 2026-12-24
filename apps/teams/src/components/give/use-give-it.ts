"use client";

import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useChange } from "../use-change";
import { giveAction, giveByLinkAction } from "./give-actions";
import { type Giving } from "./giving";

function useRefusals(): Record<string, string> {
  const t = useExtracted();

  return {
    dayPassed: t({
      description: "Somebody gave a course by a day in the past.",
      message: "That day has passed. Pick another one.",
    }),
    noPlan: t({
      description: "A company with no plan can't give anything to its people.",
      message: "Your company needs a plan before it gives anything to a team.",
    }),
    nobody: t({
      description: "Somebody gave a course to nobody.",
      message: "Nobody is there yet. Copy a link to bring them in.",
    }),
    notReady: t({
      description: "A course or practice isn't approved yet.",
      message: "Somebody has to say yes to it first.",
    }),
    notTested: t({
      description:
        "A conversation to practice, or a course with one, can't be given until our test of it passed.",
      message: "Its practice has to pass its test first.",
    }),
  };
}

/** Saves it, and says how many people have it now. */
export function useGiveIt({
  company,
  onDone,
  waiting,
}: {
  company: string;
  onDone: () => void;
  /** Whoever gets it once it's written in their language. */
  waiting: number;
}) {
  const t = useExtracted();
  const refusals = useRefusals();
  const { change, pending } = useChange();
  const [link, setLink] = useState<string | null>(null);

  const giveIt = (giving: Giving) =>
    change(() => giveAction({ company, input: giving }), {
      onReady: ({ isGoing, people }) => {
        showSuccessToast(
          isGoing
            ? t({
                description:
                  "A course was just given to a very large group. It takes a few minutes.",
                message: "On its way to everyone",
              })
            : t(
                "{count, plural, =0 {Whoever joins gets it} one {# person has it} other {# people have it}}",
                { count: Math.max(0, people - waiting) },
              ),
        );

        onDone();
      },
      refusals,
    });

  const giveByLink = (giving: Giving) =>
    change(() => giveByLinkAction({ company, input: giving }), {
      onReady: ({ path }) => setLink(path),
      refusals,
    });

  return { giveByLink, giveIt, link, pending };
}
