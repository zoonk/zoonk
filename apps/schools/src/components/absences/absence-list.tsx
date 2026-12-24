"use client";

import { Face } from "@/components/class/face";
import { useRelationName } from "@/components/people/role-name";
import { callFamilyAction, sayWhereTheyAreAction } from "@/lib/message-actions";
import { getAnswerFilePath, getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { cn } from "@zoonk/ui/lib/utils";
import {
  CircleDashedIcon,
  ClockIcon,
  MailOpenIcon,
  MessageSquareTextIcon,
  PhoneIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type State = WaitingAbsence["state"];

const STATE_ICONS = {
  alarm: TriangleAlertIcon,
  later: ClockIcon,
  nobody: TriangleAlertIcon,
  opened: MailOpenIcon,
  sent: SendIcon,
  toRead: MessageSquareTextIcon,
  unreached: TriangleAlertIcon,
  waiting: CircleDashedIcon,
} as const;

/** Those whose family won't answer by itself: somebody has to pick up a phone. */
const CALL_NOW = new Set<State>(["alarm", "nobody", "unreached"]);

function useStateNames(): Record<State, string> {
  const t = useExtracted();

  return {
    alarm: t({
      description: "The family of a child who isn't at school didn't know. Somebody must call.",
      message: "The family didn’t know",
    }),
    later: t({ description: "A family said their child comes later.", message: "Coming later" }),
    nobody: t({
      description: "No adult of this child can get a message from the school.",
      message: "Nobody to write to",
    }),
    opened: t({
      description: "A family opened a message and hasn't answered.",
      message: "Read, no answer",
    }),
    sent: t({ description: "A message left and nobody opened it.", message: "Not opened yet" }),
    toRead: t({
      description:
        "The family of a child who isn't at school answered in their own words, which somebody at school reads.",
      message: "Read their answer",
    }),
    unreached: t({
      description: "A message about a child who isn't at school reached nobody.",
      message: "Nobody opened it",
    }),
    waiting: t({ description: "A message is about to go out.", message: "Asking the family" }),
  };
}

/** Everyone to call for one child, one tap each. The tap also tells the others that somebody is on it. */
function Phones({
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

function WaitingChild({
  absence,
  help,
}: {
  absence: WaitingAbsence;
  help: readonly { name: string; phone: string }[];
}) {
  const t = useExtracted();
  const names = useStateNames();
  const { change, pending } = useChange({ notFound: t("Somebody already closed this one") });
  const [where, setWhere] = useState("");
  const { absenceId, calling, className, heard, initials, name, personId, state } = absence;
  const Icon = STATE_ICONS[state];
  const isUrgent = CALL_NOW.has(state);
  const isAlarm = state === "alarm";

  return (
    <li
      className={cn(
        "ring-border flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset sm:p-6",
        isAlarm && "bg-warning/10 ring-warning ring-2",
      )}
      data-slot="waiting-child"
    >
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <Face className="size-12 text-base" initials={initials} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 max-sm:basis-1/2">
          <LearnLink
            className="text-lg font-semibold wrap-anywhere"
            href={getStudentPath(personId)}
          >
            {name}
          </LearnLink>
          <span className="text-muted-foreground text-sm">{className}</span>
        </span>
        <span
          className={cn(
            "flex items-center gap-2 text-sm font-medium max-sm:w-full sm:text-end",
            isUrgent && "text-warning-text",
          )}
        >
          <Icon aria-hidden="true" className="size-4.5 shrink-0" />
          {names[state]}
        </span>
      </div>
      {heard.map(({ deliveryId, hasVoice, words }) => (
        <div className="flex flex-col gap-2" key={deliveryId}>
          {words && (
            <blockquote className="bg-muted/60 rounded-xl p-4 text-base wrap-anywhere">
              {words}
            </blockquote>
          )}
          {hasVoice && (
            // oxlint-disable-next-line jsx-a11y/media-has-caption -- Somebody hears it because nobody could write it down.
            <audio
              aria-label={t("Their voice")}
              className="w-full max-w-md"
              controls
              preload="none"
              src={getAnswerFilePath(deliveryId, "voice")}
            />
          )}
        </div>
      ))}
      {calling && (
        <p className="flex items-center gap-2 text-sm">
          <DoneMark />
          {t({
            description: "Somebody at school said they're calling a child's family.",
            message: "{name} is calling",
            values: { name: calling },
          })}
        </p>
      )}
      <Phones absence={absence} isUrgent={isUrgent} />
      {isAlarm && help.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("If nobody finds them")}</span>
          <div className="flex flex-wrap gap-2">
            {help.map(({ name: called, phone }) => (
              <a
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" }),
                  "h-auto justify-start py-2.5 text-start whitespace-normal",
                )}
                href={`tel:${phone}`}
                key={phone}
              >
                <PhoneIcon aria-hidden="true" />
                {`${called} · ${phone}`}
              </a>
            ))}
          </div>
        </div>
      )}
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          change(() => sayWhereTheyAreAction({ absenceId, personId, words: where }));
        }}
      >
        <Input
          aria-label={t("Where is {name}?", { name })}
          onChange={(event) => setWhere(event.target.value)}
          placeholder={t({
            description: "A field: somebody found out where a child who isn't at school is.",
            message: "Where are they?",
          })}
          value={where}
        />
        {isAlarm ? (
          <EnterButton busy={pending} disabled={where.trim() === ""} size="lg" type="submit">
            {t({ description: "[button] Closes the alarm about a child.", message: "Found" })}
          </EnterButton>
        ) : (
          <Button
            busy={pending}
            disabled={where.trim() === ""}
            size="lg"
            type="submit"
            variant="outline"
          >
            {t({
              description: "[button] Ends what a person was doing and closes it.",
              message: "Done",
            })}
          </Button>
        )}
      </form>
    </li>
  );
}

/** The children nobody has heard about, the ones a phone can't wait for first. */
export function AbsenceList({
  absences,
  help,
}: {
  absences: readonly WaitingAbsence[];
  help: readonly { name: string; phone: string }[];
}) {
  const t = useExtracted();

  return absences.length > 0 ? (
    <ul className="flex flex-col gap-4">
      {absences.map((absence) => (
        <WaitingChild absence={absence} help={help} key={absence.absenceId} />
      ))}
    </ul>
  ) : (
    <p className="flex items-center gap-2.5 text-lg">
      <DoneMark className="size-6" />
      {t({
        description: "The office's page, when every child who isn't at school was explained.",
        message: "Everyone is accounted for",
      })}
    </p>
  );
}
