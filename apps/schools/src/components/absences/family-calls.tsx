"use client";

import { useRelationName } from "@/components/people/role-name";
import { callFamilyAction, sayNoAnswerAction, sayWhatTheySaidAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Said = "later" | "sick" | "unknown";

/** How the call went, for whoever is on it, and who's on it for everybody else. */
export function CallAnswer({
  absence: { absenceId, calling, day, personId },
  today,
}: {
  absence: WaitingAbsence;
  today: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange({ notFound: t("Somebody already closed this one") });

  if (!calling) {
    return null;
  }

  const { adultId, isYou, name } = calling;

  if (!isYou || !adultId) {
    return (
      <p className="flex items-center gap-2 text-sm">
        <DoneMark />
        {t({
          description: "Somebody at school said they're calling a child's family.",
          message: "{name} is calling",
          values: { name },
        })}
      </p>
    );
  }

  const say = (said: Said) =>
    change(() => sayWhatTheySaidAction({ absenceId, adultId, personId, said }));

  const isToday = day === today;

  return (
    <div className="flex flex-col gap-3">
      <span className="text-sm font-medium">{t("What did they say?")}</span>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={pending}
          onClick={() => change(() => sayNoAnswerAction({ absenceId, adultId, personId }))}
          size="lg"
          variant="outline"
        >
          {t({ description: "A phone call nobody picked up.", message: "No answer" })}
        </Button>
        <Button disabled={pending} onClick={() => say("sick")} size="lg" variant="outline">
          {t("Sick")}
        </Button>
        {isToday && (
          <>
            <Button disabled={pending} onClick={() => say("later")} size="lg" variant="outline">
              {t({ description: "A child is coming to school now.", message: "On the way" })}
            </Button>
            <Button disabled={pending} onClick={() => say("unknown")} size="lg" variant="outline">
              {t({
                description: "A family doesn't know where their child is. It raises an alarm.",
                message: "They don’t know",
              })}
            </Button>
          </>
        )}
      </div>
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
      {phones.map(({ adultId, name, number, relation, shown }, index) => (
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
          onClick={() => void callFamilyAction({ absenceId, adultId, personId })}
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
