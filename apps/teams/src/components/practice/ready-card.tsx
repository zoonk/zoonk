"use client";

import { PracticeCard } from "@/components/look/practice-card";
import { type PracticePerson } from "@zoonk/core/practice/practice-person";
import { useWho } from "./practice-words";
import { addReadyAction } from "./situation-actions";
import { usePracticeAction } from "./use-practice-action";

/** One of ours the company doesn't use yet. Opening it makes it the company's, to change and give. */
export function ReadyCard({
  company,
  person,
  readyId,
  says,
  starts,
}: {
  company: string;
  person: PracticePerson;
  readyId: string;
  says: string;
  starts: "annoyed" | "listening";
}) {
  const who = useWho();
  const add = usePracticeAction();

  return (
    <PracticeCard
      mood={starts}
      open={{
        onClick: () => {
          if (!add.isBusy) {
            add.run(() => addReadyAction({ company, readyId }));
          }
        },
      }}
      person={person}
      says={says}
      who={who(person)}
    />
  );
}
