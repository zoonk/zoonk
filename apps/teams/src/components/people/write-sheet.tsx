"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { useTellSent } from "@/components/hears/use-tell-sent";
import { writeToPeopleAction } from "@/components/results/lead-actions";
import { useChange } from "@/components/use-change";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { WhoGetsIt } from "./who-gets-it";

const MAX_WORDS = 1000;

/** It goes to each of them alone. */
export function WriteSheet({
  about,
  company,
  onClose,
  onSent,
  people,
  title,
  written = "",
}: {
  about?: { id: string; kind: "situation" | "training" };
  company: string;
  onClose: () => void;
  onSent: () => void;
  people: readonly { id: string; name: string }[];
  title?: string;
  written?: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const tellSent = useTellSent(company);
  const [words, setWords] = useState(written);

  return (
    <FactSheet
      busy={pending}
      disabled={words.trim() === ""}
      done={t({
        description: "A button. Sends a message to the people counted beside it.",
        message: "{count, plural, one {Send} other {Send to the #}}",
        values: { count: people.length },
      })}
      onClose={onClose}
      onDone={() =>
        change(
          () =>
            writeToPeopleAction({
              company,
              input: { about, personIds: people.map(({ id }) => id), words },
            }),
          {
            onReady: (hears) => {
              tellSent(
                t({
                  description: "A message was sent to people of a company.",
                  message: "{count, plural, one {Sent to # person} other {Sent to # people}}",
                  values: { count: hears.people },
                }),
                hears,
              );

              onSent();
            },
          },
        )
      }
      title={
        title ??
        t({
          description: "Title of a sheet that writes to several people at work.",
          message: "{count, plural, one {Write to # person} other {Write to # people}}",
          values: { count: people.length },
        })
      }
    >
      <WhoGetsIt people={people} />
      <Textarea
        aria-label={t({ description: "A field with a message to people.", message: "Message" })}
        autoFocus
        className="min-h-32"
        maxLength={MAX_WORDS}
        onChange={(event) => setWords(event.target.value)}
        value={words}
      />
      <p className="text-muted-foreground text-sm">
        {t({
          description: "Under a message for several people.",
          message: "Each of them gets it alone, by email.",
        })}
      </p>
    </FactSheet>
  );
}
