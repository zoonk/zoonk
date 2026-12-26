"use client";

import { useRelationName } from "@/components/people/role-name";
import { callFamilyAction, sayWhoAnsweredAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Whoever is calling says who answered, so that adult hears from us too when it changes. */
export function WhoAnswered({
  absence: { absenceId, calling, personId, phones },
}: {
  absence: WaitingAbsence;
}) {
  const t = useExtracted();
  const { change, pending } = useChange({ notFound: t("Somebody already closed this one") });
  const adults = [...new Map(phones.map((phone) => [phone.adultId, phone])).values()];

  const nameAnswered = (name: string) =>
    t({
      description: "[button] An adult of a missing child answered the school's phone call.",
      message: "{name} answered",
      values: { name },
    });

  const facts = [
    t({
      description: "Somebody at school said they're calling a child's family.",
      message: "{name} is calling",
      values: { name: calling ?? "" },
    }),
    ...adults.filter(({ isReached }) => isReached).map(({ name }) => nameAnswered(name)),
  ];

  return (
    <div className="flex flex-col items-start gap-3">
      <ul className="flex flex-col gap-2">
        {facts.map((fact) => (
          <li className="flex items-center gap-2 text-sm" key={fact}>
            <DoneMark />
            {fact}
          </li>
        ))}
      </ul>
      {adults
        .filter(({ isReached }) => !isReached)
        .map(({ adultId, name }) => (
          <Button
            busy={pending}
            key={adultId}
            onClick={() => change(() => sayWhoAnsweredAction({ absenceId, adultId, personId }))}
            size="lg"
            variant="outline"
          >
            {nameAnswered(name)}
          </Button>
        ))}
    </div>
  );
}

/** Everyone to call for one child, one tap each. The tap also tells the others that somebody is on it. */
export function Phones({
  absence: { absenceId, personId, phones },
  isUrgent,
}: {
  absence: WaitingAbsence;
  isUrgent: boolean;
}) {
  const t = useExtracted();
  const nameRelation = useRelationName();

  if (phones.length === 0) {
    return (
      <p className="text-sm">
        {t("There’s no phone for this family. Look at the enrollment form.")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {phones.map(({ name, number, relation, shown }, index) => (
        <a
          className={cn(
            buttonVariants({
              size: "lg",
              variant: isUrgent && index === 0 ? "default" : "outline",
            }),
            "h-auto justify-start gap-3 py-2.5 text-start",
          )}
          href={`tel:${number}`}
          key={`${name}-${number}`}
          // oxlint-disable-next-line zoonk/held-press-control -- A link that dials: the phone takes the press itself.
          onClick={() => void callFamilyAction({ absenceId, personId })}
        >
          <PhoneIcon aria-hidden="true" className="size-4.5!" />
          <span className="flex flex-col">
            <span>{shown}</span>
            <span className="text-xs font-normal opacity-80">
              {`${name} · ${nameRelation(relation)}`}
            </span>
          </span>
        </a>
      ))}
    </div>
  );
}
