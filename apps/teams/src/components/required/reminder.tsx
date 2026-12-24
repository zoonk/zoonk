"use client";

import { WriteSheet } from "@/components/people/write-sheet";
import { useWritten } from "@/components/results/write-to";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** One message to whoever still has a training, already written, to read before it goes. */
export function Reminder({
  company,
  dueOn,
  id,
  people,
  title,
  today,
}: {
  company: string;
  dueOn: Date | null;
  id: string;
  people: readonly { id: string; name: string }[];
  title: string;
  today: Date;
}) {
  const t = useExtracted();
  const written = useWritten({ dueOn, minutes: null, title }, today);
  const [isOpen, setIsOpen] = useState(false);

  const label = t({
    description:
      "[button] Opens a message, already written, to the people who still have a training.",
    message: "{count, plural, one {Remind # person} other {Remind # people}}",
    values: { count: people.length },
  });

  return (
    <>
      <EnterButton onClick={() => setIsOpen(true)}>{label}</EnterButton>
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
