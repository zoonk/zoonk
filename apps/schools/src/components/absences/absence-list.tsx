"use client";

import { Face } from "@/components/class/face";
import { sayWhereTheyAreAction } from "@/lib/message-actions";
import { showPastDay, showTimeOfDay } from "@/lib/school-clock";
import { getStudentPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
import { Phones, WhoAnswered } from "./family-calls";
import { FamilySaid } from "./family-said";
import { MarkedHere } from "./marked-here";

type State = WaitingAbsence["state"];

const STATE_ICONS = {
  alarm: TriangleAlertIcon,
  later: ClockIcon,
  nobody: TriangleAlertIcon,
  notAsked: CircleDashedIcon,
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
      description: "A child isn't at school and nobody knows where they are. Somebody must call.",
      message: "Nobody knows where they are",
    }),
    later: t({ description: "A family said their child comes later.", message: "Coming later" }),
    nobody: t({
      description: "No adult of this child can get a message from the school.",
      message: "Nobody to write to",
    }),
    notAsked: t({
      description:
        "A child wasn't at school on an earlier day, and the school heard too late to ask the family why.",
      message: "Nobody asked the family",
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

type Place = {
  help: readonly { name: string; phone: string }[];
  mayOpenFiles: boolean;
  timeZone: string;
  today: string;
};

function WaitingChild({
  absence,
  help,
  mayOpenFiles,
  timeZone,
  today,
}: Place & { absence: WaitingAbsence }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const names = useStateNames();
  const { change, pending } = useChange({ notFound: t("Somebody already closed this one") });
  const [where, setWhere] = useState("");

  const { absenceId, calling, className, day, heard, here, initials, name, personId, state } =
    absence;

  const isPast = day < today;

  const lastSeen =
    absence.lastSeenAt && showTimeOfDay({ at: absence.lastSeenAt, locale, timeZone });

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
            className="hit-area relative w-fit text-lg font-semibold wrap-anywhere"
            href={getStudentPath(personId)}
          >
            {name}
          </LearnLink>
          <span className="text-muted-foreground text-sm">
            {[className, isPast && showPastDay({ day, locale, today })].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span
          className={cn(
            "flex items-center gap-2 text-sm font-medium max-sm:w-full sm:text-end",
            isUrgent && "text-warning-text",
          )}
        >
          <Icon aria-hidden="true" className="size-4.5 shrink-0" />
          {lastSeen && isAlarm
            ? t({
                description:
                  "A child who was at school this morning and isn't in class anymore, with when a class last had them.",
                message: "In class until {time}",
                values: { time: lastSeen },
              })
            : names[state]}
        </span>
      </div>
      {heard.length > 0 && (
        <FamilySaid heard={heard} mayOpenFiles={mayOpenFiles} timeZone={timeZone} today={today} />
      )}
      {here && <MarkedHere here={here} name={name} today={today} />}
      {calling && <WhoAnswered absence={absence} />}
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
          aria-label={
            isPast ? t("Why wasn’t {name} here?", { name }) : t("Where is {name}?", { name })
          }
          onChange={(event) => setWhere(event.target.value)}
          placeholder={
            isPast
              ? t({
                  description: "A field: somebody found out why a child missed a day of school.",
                  message: "Why weren’t they here?",
                })
              : t({
                  description: "A field: somebody found out where a child who isn't at school is.",
                  message: "Where are they?",
                })
          }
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
  ...place
}: Place & { absences: readonly WaitingAbsence[] }) {
  const t = useExtracted();

  return absences.length > 0 ? (
    <ul className="flex flex-col gap-4">
      {absences.map((absence) => (
        <WaitingChild absence={absence} key={absence.absenceId} {...place} />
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
