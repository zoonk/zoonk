"use client";

import { TextField } from "@/components/app/text-field";
import { announceAbsenceAction } from "@/lib/family-actions";
import { getChildPath } from "@/lib/family-paths";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { addIsoDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { useState } from "react";

export type AwayReason = "later" | "other" | "sick";

const MOST_DAYS = 13;
const MAX_WORDS = 1000;

type Days = {
  endsOn: string;
  /** Picked for them, so the first day they press takes its place. */
  isSuggested?: boolean;
  startsOn: string;
};

/** A day pressed after the ones picked goes on to it, one before starts there, and one of them is alone again. */
function pressDay({
  day,
  days: { endsOn, isSuggested, startsOn },
}: {
  day: string;
  days: Days;
}): Days {
  if (isSuggested) {
    return { endsOn: day, startsOn: day };
  }

  if (day > endsOn) {
    return { endsOn: day, startsOn };
  }

  return day < startsOn ? { endsOn, startsOn: day } : { endsOn: day, startsOn: day };
}

function DayButton({
  day,
  isPicked,
  onPress,
}: {
  day: string;
  isPicked: boolean;
  onPress: () => void;
}) {
  const locale = useAppLocale();
  const format = useFormatNumber();

  return (
    <button
      aria-pressed={isPicked}
      className={cn(
        "press focus-visible:ring-ring/50 flex min-w-0 flex-col items-center gap-0.5 rounded-xl py-3 outline-none focus-visible:ring-[3px]",
        isPicked ? "bg-foreground text-background picked:forced-fill" : "bg-muted/70",
      )}
      onClick={onPress}
      type="button"
    >
      <span className="sr-only">
        {formatIsoDate({ isoDate: day, locale, role: "sentence", today: day, weekday: true })}
      </span>
      <span aria-hidden="true" className="text-sm font-medium">
        {formatWeekdayName({ locale, weekday: parseIsoDay(day).getUTCDay(), width: "short" })}
      </span>
      <span aria-hidden="true" className="text-2xl font-semibold tabular-nums">
        {format(parseIsoDay(day).getUTCDate())}
      </span>
    </button>
  );
}

/** Which days, picked from the next ones with classes, or typed when it's another. */
export function AwayDays({
  classDays,
  name,
  personId,
  reason,
  today,
}: {
  classDays: readonly string[];
  name: string;
  personId: string;
  reason: AwayReason;
  today: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const isOne = reason === "later";
  const first = classDays[0] ?? today;
  const [days, setDays] = useState<Days>({ endsOn: first, isSuggested: true, startsOn: first });
  const [isTyping, setIsTyping] = useState(classDays.length === 0);
  const [said, setSaid] = useState("");
  const { endsOn, startsOn } = days;

  const { change, pending } = useChange({
    alreadyAsked: t("The school asked you about this day. Answer their message."),
    alreadyKnown: t("The school already knows about that day."),
    isHere: t("A class marked them here today."),
    noClasses: t("There’s no school on those days."),
  });

  const send = () =>
    change(
      () =>
        announceAbsenceAction({
          endsOn: isOne ? startsOn : endsOn,
          personId,
          reason,
          startsOn,
          words: said,
        }),
      {
        onDone: ({ next }) => {
          // Otherwise the child's page says what the school knows, and takes it back.
          if (next === "sent") {
            showSuccessToast(
              t({
                description: "[sent-message] The school has what a family said.",
                message: "Sent",
              }),
            );
          }

          router.push(getChildPath(personId));
        },
      },
    );

  return (
    <>
      {!isTyping && (
        <div className="flex flex-col items-start gap-3">
          <div
            aria-label={name}
            className="grid w-full max-w-xl auto-cols-fr grid-flow-col gap-2.5"
            role="group"
          >
            {classDays.map((day) => (
              <DayButton
                day={day}
                isPicked={startsOn <= day && day <= (isOne ? startsOn : endsOn)}
                key={day}
                onPress={() =>
                  setDays(isOne ? { endsOn: day, startsOn: day } : pressDay({ day, days }))
                }
              />
            ))}
          </div>
          <Button edge="start" onClick={() => setIsTyping(true)} variant="ghost">
            {isOne
              ? t({
                  description: "Picks a day that isn't among the next five.",
                  message: "Another day",
                })
              : t({
                  description: "Picks days that aren't among the next five.",
                  message: "Other days",
                })}
          </Button>
        </div>
      )}
      {isTyping && (
        <div className="grid max-w-xl grid-cols-2 gap-3">
          <TextField
            label={
              isOne
                ? t({ description: "The day a child comes in late to school.", message: "Day" })
                : t({ description: "The day a child's absence starts.", message: "Starts" })
            }
            min={today}
            onChange={(next) => setDays({ endsOn: endsOn < next ? next : endsOn, startsOn: next })}
            required
            type="date"
            value={startsOn}
          />
          {!isOne && (
            <TextField
              label={t({ description: "The day a child's absence ends.", message: "Ends" })}
              max={startsOn && addIsoDays({ day: startsOn, days: MOST_DAYS })}
              min={startsOn}
              onChange={(next) => setDays({ endsOn: next, startsOn })}
              required
              type="date"
              value={endsOn}
            />
          )}
        </div>
      )}
      <div className="max-w-xl">
        <TextField label={t("Say more")} maxLength={MAX_WORDS} onChange={setSaid} value={said} />
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={pending} disabled={!startsOn} onClick={send}>
            {t("Tell the school")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
