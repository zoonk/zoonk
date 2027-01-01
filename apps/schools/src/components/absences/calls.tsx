"use client";

import { useRelationName } from "@/components/people/role-name";
import { callFamilyAction } from "@/lib/message-actions";
import { showTimeOfDay } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { PhoneIcon, PhoneOutgoingIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Phone, findNextPhone } from "./next-phone";

const CARD_CLASS = "flex min-h-18 items-center gap-4 rounded-xl px-5 py-3.5";
const FACE = 40;

/** One number, large enough to read off a computer's screen into a phone. A press dials it and tells the others. */
function NumberCard({
  isNext,
  onCall,
  phone: { last, name, number, relation, shown },
  timeZone,
}: {
  isNext: boolean;
  onCall?: () => void;
  phone: Phone;
  timeZone: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const nameRelation = useRelationName();

  return (
    <a
      className={cn(
        CARD_CLASS,
        "focus-visible:ring-ring/50 press outline-none focus-visible:ring-[3px]",
        isNext
          ? "bg-primary text-primary-foreground hover:bg-primary/90"
          : "bg-muted/70 hover:bg-muted",
      )}
      data-slot="call"
      href={`tel:${number}`}
      // oxlint-disable-next-line zoonk/held-press-control -- A link that dials: the phone takes the press itself.
      onClick={onCall}
    >
      <PhoneIcon aria-hidden="true" className="size-5 shrink-0" />
      <span
        className={cn("flex min-w-0 flex-1 flex-col", last && !isNext && "text-muted-foreground")}
      >
        <span className="text-base font-semibold wrap-anywhere">{name}</span>
        <span className={cn("tabular-nums", isNext ? "opacity-75" : "text-muted-foreground")}>
          {`${nameRelation(relation)} · `}
          <span className="whitespace-nowrap">{shown}</span>
        </span>
      </span>
      {last && (
        <span
          className={cn(
            "hidden shrink-0 items-center gap-1.5 text-sm tabular-nums sm:flex",
            isNext ? "opacity-75" : "text-muted-foreground",
          )}
        >
          <PhoneOutgoingIcon aria-hidden="true" className="size-4" />
          <span className="sr-only">
            {t({ description: "Before the time of the last call.", message: "Called at" })}
          </span>
          {showTimeOfDay({ at: last.at, locale, timeZone })}
        </span>
      )}
    </a>
  );
}

/** Somebody who's being called has the caller's face, and can't be called twice. */
function OnThePhone({
  calling,
  phone,
}: {
  calling: NonNullable<WaitingAbsence["calling"]>;
  phone: Phone | undefined;
}) {
  const t = useExtracted();
  const adult = phone?.name ?? "";

  return (
    <div className={cn(CARD_CLASS, "bg-muted/70")} data-slot="on-the-phone">
      <PersonFace isNamed person={{ id: calling.personId, name: calling.name }} size={FACE} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base font-semibold wrap-anywhere">
          {calling.isYou
            ? t({
                description: "On a child's page, while this person calls one of their adults.",
                message: "You’re calling {adult}",
                values: { adult },
              })
            : t({
                description: "On a child's page, while a colleague calls one of their adults.",
                message: "{name} is calling {adult}",
                values: { adult, name: calling.name },
              })}
        </span>
        <span className="text-muted-foreground tabular-nums">{phone?.shown}</span>
      </span>
    </div>
  );
}

/** Everyone to call about one child: the next one in black, and whoever's on the phone already with who called. */
export function Calls({
  absence,
  mayAnswer,
  timeZone,
}: {
  absence: WaitingAbsence;
  mayAnswer: boolean;
  timeZone: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change } = useChange({ notFound: t("Somebody already closed this one") });
  const { absenceId, calling, personId, phones } = absence;
  const next = findNextPhone(absence);

  const tried = phones
    .filter(({ adultId, last }) => last?.how === "noAnswer" && adultId !== calling?.adultId)
    .toSorted((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? ""))[0];

  const order = next ? [next, ...phones.filter((phone) => phone !== next)] : phones;

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3" data-slot="calls">
        {order.map((phone) =>
          calling && phone.adultId === calling.adultId ? (
            <OnThePhone calling={calling} key={phone.number} phone={phone} />
          ) : (
            <NumberCard
              isNext={phone === next && mayAnswer}
              key={phone.number}
              onCall={
                mayAnswer
                  ? () =>
                      change(() =>
                        callFamilyAction({ absenceId, adultId: phone.adultId, personId }),
                      )
                  : undefined
              }
              phone={phone}
              timeZone={timeZone}
            />
          ),
        )}
      </div>
      {tried?.last && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "Who at school already tried to call one of a child's adults.",
            message: "{by} called {adult} at {time}, no answer",
            values: {
              adult: tried.name,
              by: tried.last.by ?? "",
              time: showTimeOfDay({ at: tried.last.at, locale, timeZone }),
            },
          })}
        </p>
      )}
    </div>
  );
}
