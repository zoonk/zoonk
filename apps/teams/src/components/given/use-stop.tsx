"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { seeGivingAction, stopGivingAction } from "@/lib/actions/given-actions";
import { type seeGiving } from "@zoonk/core/teams/giving/see-giving";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { useGivenRefusals } from "./use-given-refusals";

type Giving = z.output<typeof seeGiving.output>;

/** What stops, for whom, and what happens to whoever is on it, before anybody presses. */
function useStopWords() {
  const t = useExtracted();
  const format = useFormatter();

  const toWho = ({ forEveryone, to }: Giving) => {
    if (forEveryone) {
      return t({
        description: "Ends “Take a course back from…”: from every person at the company.",
        message: "everyone",
      });
    }

    return to.length > 0 ? format.list(to) : null;
  };

  return {
    toTitle: (giving: Giving, title: string) => {
      const who = toWho(giving);

      return who
        ? t({
            description:
              "People stop having something they were given. {who} is a team, some names or “everyone”.",
            message: "Take {title} back from {who}?",
            values: { title, who },
          })
        : t({
            description: "People stop having something they were given.",
            message: "Take {title} back?",
            values: { title },
          });
    },
    toWords: ({ notYet, started }: Giving) =>
      [
        notYet > 0 &&
          t({
            description: "What happens when people stop having something they were given.",
            message:
              "{count, plural, one {# person hasn’t started, and won’t have it anymore.} other {# people haven’t started, and won’t have it anymore.}}",
            values: { count: notYet },
          }),
        started > 0 &&
          t({
            description: "What happens when people stop having something they were given.",
            message:
              "{count, plural, one {# person started, and can finish it.} other {# people started, and can finish it.}}",
            values: { count: started },
          }),
        t({
          description: "What happens when people stop having something they were given.",
          message: "Nobody new gets it.",
        }),
      ]
        .filter((line) => line !== false)
        .join(" "),
  };
}

/** Asks what stopping would do, says it, and stops. */
export function useStop({
  assignmentId,
  company,
  title,
}: {
  assignmentId: string;
  company: string;
  title: string;
}) {
  const refusals = useGivenRefusals();
  const t = useExtracted();
  const words = useStopWords();
  const reading = useChange();
  const stopping = useChange();
  const [giving, setGiving] = useState<Giving | null>(null);

  return {
    ask: () =>
      reading.change(() => seeGivingAction(company, { assignmentId }), {
        onReady: setGiving,
        refusals,
      }),
    dialog: giving && (
      <ConfirmDialog
        action={t({ description: "A button. Takes back what was given.", message: "Take it back" })}
        busy={stopping.pending}
        description={words.toWords(giving)}
        onClose={() => setGiving(null)}
        onConfirm={() =>
          stopping.change(() => stopGivingAction(company, { assignmentId }), {
            onReady: () => setGiving(null),
            refusals,
          })
        }
        title={words.toTitle(giving, title)}
      />
    ),
    pending: reading.pending,
  };
}
