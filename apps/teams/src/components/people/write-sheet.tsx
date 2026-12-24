"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { writeToPeopleAction } from "@/components/results/lead-actions";
import { useChange } from "@/components/use-change";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_WORDS = 1000;

/** One message for several people, which goes to each of them alone. */
export function WriteSheet({
  about,
  company,
  onClose,
  onSent,
  people,
  title,
  written = "",
}: {
  /** The course or the conversation it's about. */
  about?: { id: string; kind: "situation" | "training" };
  company: string;
  onClose: () => void;
  onSent: () => void;
  people: readonly { id: string; name: string }[];
  title?: string;
  /** The words to start from. */
  written?: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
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
            onReady: () => {
              showSuccessToast(
                t({
                  description: "A message was sent. It arrives inside people's working hours.",
                  message: "They get it in their work hours",
                }),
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
