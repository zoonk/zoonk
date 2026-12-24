"use client";

import { WriteSheet } from "@/components/people/write-sheet";
import { useWritten } from "@/components/results/write-to";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** One message to whoever still has a training, already written, to read before it goes. */
export function Reminder({
  company,
  dueOn,
  id,
  isMain = false,
  people,
  title,
  today,
}: {
  company: string;
  dueOn: Date | null;
  id: string;
  /** The page's main action, in its bottom bar. */
  isMain?: boolean;
  people: readonly { id: string; name: string }[];
  title: string;
  today: Date;
}) {
  const t = useExtracted();
  const written = useWritten({ dueOn, minutes: null, title }, today);
  const [isOpen, setIsOpen] = useState(false);

  const label = t({
    description:
      "A button. Opens a message, already written, to the people who still have a training.",
    message: "{count, plural, one {Remind # person} other {Remind # people}}",
    values: { count: people.length },
  });

  return (
    <>
      {isMain ? (
        <EnterButton onClick={() => setIsOpen(true)}>{label}</EnterButton>
      ) : (
        <Button onClick={() => setIsOpen(true)} variant="outline">
          {label}
        </Button>
      )}
      {isOpen && (
        <WriteSheet
          about={{ id, kind: "training" }}
          company={company}
          onClose={() => setIsOpen(false)}
          onSent={() => setIsOpen(false)}
          people={people}
          title={label}
          written={written}
        />
      )}
    </>
  );
}
