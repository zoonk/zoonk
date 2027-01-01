"use client";

import { SettleCard } from "@/components/look/settle-card";
import { type listWaitingPeople } from "@zoonk/core/teams/joining/answer-people";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { DeclineButton, type LetIn, useDecline, useLetIn } from "./answer-joining";

type WaitingPerson = z.output<typeof listWaitingPeople.output>[number];

const FACE_SIZE = 56;

/** Once a plan's sheet is open, it says what they wait for. */
function tell({ plan, words }: LetIn) {
  if (!plan) {
    showSuccessToast(words);
    return;
  }

  void plan.then((isOpen) => {
    if (!isOpen) {
      showSuccessToast(words);
    }
  });
}

/** Somebody was just answered, so the next press on the same spot never lands on somebody else. */
function Answered({ onNext, person }: { onNext: () => void; person: WaitingPerson }) {
  const t = useExtracted();

  return (
    <SettleCard
      picture={<PersonFace isNamed person={person} size={FACE_SIZE} />}
      title={t({
        description: "Whoever asked to join was just answered. {name} is that person.",
        message: "{name} has your answer",
        values: { name: person.name },
      })}
    >
      <Button onClick={onNext} size="lg" variant="outline">
        {t({
          description:
            "A button. After somebody who asked to join was answered: shows the next one.",
          message: "Next person",
        })}
      </Button>
    </SettleCard>
  );
}

/** Whoever asked to join, one at a time, and all of them in one press. */
export function WaitingCard({
  company,
  people,
}: {
  company: string;
  people: readonly WaitingPerson[];
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();
  const { letIn, pending } = useLetIn(company);
  const declining = useDecline(company);
  const [answered, setAnswered] = useState<WaitingPerson | null>(null);
  const [first] = people;

  if (!first) {
    return null;
  }

  if (answered) {
    return <Answered onNext={() => setAnswered(null)} person={answered} />;
  }

  const { askedAt, email, group, name } = first;
  const isBusy = pending || declining.pending;

  return (
    <SettleCard
      line={[email, group, formatDate(askedAt)].filter(Boolean).join(", ")}
      picture={<PersonFace isNamed person={first} size={FACE_SIZE} />}
      title={t("{count, plural, one {{names} wants to join} other {{names} want to join}}", {
        count: 1,
        names: name,
      })}
    >
      <DeclineButton
        busy={declining.pending}
        disabled={pending}
        onClick={() => declining.decline(first, () => setAnswered(first))}
        person={first}
        size="lg"
      />
      {people.length > 1 && (
        <Button disabled={isBusy} onClick={() => letIn(people, tell)} size="lg" variant="outline">
          {t("{count, plural, =2 {Let both in} other {Let all # in}}", { count: people.length })}
        </Button>
      )}
      <EnterButton
        busy={pending}
        className={cn(people.length > 1 && "max-sm:min-w-full")}
        disabled={declining.pending}
        onClick={() =>
          letIn([first], (answer) => {
            setAnswered(first);
            tell(answer);
          })
        }
        size="lg"
      >
        {t({ description: "A button. Says yes to somebody who asked to join.", message: "Let in" })}
      </EnterButton>
    </SettleCard>
  );
}
