"use client";

import { type MessageAddress, askMessage } from "@/lib/message-requests";
import { showSchoolMoment } from "@/lib/school-clock";
import { type bookMeeting, type seeMeetingTimes } from "@zoonk/core/schools/meetings/book-meeting";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { MapPinIcon, PhoneIcon, VideoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { type z } from "zod";
import { ON_COVER_CLASS } from "../look/school-cover";

type Times = z.output<typeof seeMeetingTimes.output>;
type Way = Times["times"][number]["how"];

const WAY_ICONS = { inPerson: MapPinIcon, phone: PhoneIcon, video: VideoIcon } as const;

export function useMeetingWays(): Record<Way, string> {
  const t = useExtracted();

  return {
    inPerson: t({ description: "How a meeting happens.", message: "At school" }),
    phone: t({ description: "How a meeting happens.", message: "By phone" }),
    video: t({ description: "How a meeting happens.", message: "By video" }),
  };
}

/** "At school, Room 12": whether to drive there, before anybody picks an hour. */
export function MeetingPlace({
  className,
  how,
  place,
}: Pick<Times["times"][number], "how" | "place"> & { className?: string }) {
  const ways = useMeetingWays();
  const Icon = WAY_ICONS[how];

  return (
    <span className={cn("flex items-center gap-2 text-base wrap-anywhere", className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {how === "video" && place ? (
        <a className="soft-link" href={place} rel="noreferrer" target="_blank">
          {ways[how]}
        </a>
      ) : (
        [ways[how], place].filter(Boolean).join(", ")
      )}
    </span>
  );
}

/** The one they have, with where it is, and what gives it back. */
function Booked({
  busy,
  onChange,
  onGiveBack,
  taken: { how, place, startsAt },
  timeZone,
}: {
  busy: boolean;
  onChange: () => void;
  onGiveBack: () => void;
  taken: NonNullable<Times["taken"]>;
  timeZone: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  const { day, time } = showSchoolMoment({
    at: startsAt,
    locale,
    role: "sentence",
    timeZone,
    weekday: true,
  });

  return (
    <div className="flex flex-col gap-6" role="status">
      <div className="flex items-start gap-4">
        <DoneMark className="mt-1.5 size-7 shrink-0" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-3xl font-semibold tracking-tight">{time}</span>
          <span className="text-lg">{day}</span>
          <MeetingPlace className="text-muted-foreground" how={how} place={place} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          className={ON_COVER_CLASS}
          disabled={busy}
          onClick={onChange}
          size="lg"
          variant="outline"
        >
          {t("Another time")}
        </Button>
        <Button busy={busy} onClick={onGiveBack} size="lg" variant="ghost">
          {t({ description: "[button] Cancels a meeting with a teacher.", message: "Can’t go" })}
        </Button>
      </div>
    </div>
  );
}

function DayTimes({
  id: groupId,
  onPick,
  picked,
  timeZone,
  times,
}: {
  id: string;
  onPick: (id: string) => void;
  picked: string | null;
  timeZone: string;
  times: Times["times"];
}) {
  const locale = useAppLocale();
  const show = (at: string) => showSchoolMoment({ at, locale, timeZone, weekday: true });
  const [first] = times;

  return (
    <div aria-labelledby={groupId} className="flex flex-col gap-3" role="group">
      <span className="text-base font-medium" id={groupId}>
        {first && show(first.startsAt).day}
      </span>
      <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
        {times.map(({ id, startsAt }) => (
          <Button
            aria-pressed={picked === id}
            className={cn("h-14 rounded-xl text-lg", picked !== id && ON_COVER_CLASS)}
            key={id}
            onClick={() => onPick(id)}
            type="button"
            variant={picked === id ? "default" : "outline"}
          >
            {show(startsAt).time}
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Everything a teacher offered in one place, or one way: that first, then its hours by day. */
function PlaceTimes({ id, timeZone, times, ...picking }: React.ComponentProps<typeof DayTimes>) {
  const [first] = times;

  const days = Map.groupBy(times, ({ startsAt }) =>
    getIsoDay({ now: new Date(startsAt), timeZone }),
  );

  return (
    <div aria-labelledby={id} className="flex flex-col gap-5" role="group">
      <div id={id}>
        {first && <MeetingPlace className="text-lg" how={first.how} place={first.place} />}
      </div>
      {[...days].map(([day, own]) => (
        <DayTimes id={`${id}-${day}`} key={day} timeZone={timeZone} times={own} {...picking} />
      ))}
    </div>
  );
}

/** The times still free, by how and where they happen. One tap picks and one books. */
export function OfferedTimes({
  busy,
  onBook,
  onPick,
  picked,
  timeZone,
  times,
}: {
  busy: boolean;
  onBook: () => void;
  onPick: (id: string) => void;
  picked: string | null;
  timeZone: string;
  times: Times["times"];
}) {
  const t = useExtracted();

  const places = Map.groupBy(times, ({ how, place }) => JSON.stringify([how, place]));

  return (
    <div className="flex flex-col gap-8">
      {[...places].map(([where, there], index) => (
        <PlaceTimes
          id={`place-${index}`}
          key={where}
          onPick={onPick}
          picked={picked}
          timeZone={timeZone}
          times={there}
        />
      ))}
      {/* oxlint-disable-next-line zoonk/main-action-in-bar -- A cover holds its own button: it books the time picked right over it. */}
      <EnterButton
        busy={busy}
        className="min-h-14 w-full text-lg"
        disabled={!picked}
        enter="off"
        onClick={onBook}
        size="lg"
      >
        {t({ description: "[button] Takes the picked time for a meeting.", message: "Book it" })}
      </EnterButton>
    </div>
  );
}

/** The times a teacher offered, the school's own clock. One tap picks and one books. */
export function MeetingTimes({
  address,
  children,
}: {
  address: MessageAddress;
  /** What comes after it, once they have a time. */
  children?: React.ReactNode;
}) {
  const t = useExtracted();
  const [seen, setSeen] = useState<Times | "failed" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const [isBooking, startBooking] = useTransition();

  const read = async () => {
    const answer = await askMessage<typeof seeMeetingTimes>("seeMeetingTimes", address);
    setSeen(answer?.status === "ready" ? answer.data : "failed");
  };

  const readFirst = useEffectEvent(() => void read());

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- The times come after the page, from the address in it.
    readFirst();
  }, []);

  if (seen === null) {
    return <Skeleton className="h-40 rounded-2xl" />;
  }

  if (seen === "failed") {
    return (
      <Button className="self-start" onClick={() => void read()} size="lg" variant="outline">
        {t("Try again")}
      </Button>
    );
  }

  const book = (slotId: string | null) =>
    startBooking(async () => {
      const { data: answer } = await safeAsync(() =>
        askMessage<typeof bookMeeting>("bookMeeting", address, { slotId }),
      );

      const isTaken = answer?.status === "refused" && answer.reason === "taken";

      if (answer?.status === "ready") {
        setIsPicking(false);
      } else {
        showErrorToast(
          isTaken
            ? t("Someone just took that time. Pick another.")
            : t("That didn’t get through. Try again."),
        );
      }

      setPicked(null);
      await safeAsync(read);
    });

  const { taken, timeZone, times } = seen;

  if (taken && !isPicking) {
    return (
      <>
        <Booked
          busy={isBooking}
          onChange={() => setIsPicking(true)}
          onGiveBack={() => book(null)}
          taken={taken}
          timeZone={timeZone}
        />
        {children}
      </>
    );
  }

  if (times.length === 0) {
    return (
      <p className="text-lg">
        {t({
          description: "Every time a teacher offered for a meeting is taken.",
          message: "No times are left. Write to the teacher.",
        })}
      </p>
    );
  }

  return (
    <OfferedTimes
      busy={isBooking}
      onBook={() => book(picked)}
      onPick={setPicked}
      picked={picked}
      timeZone={timeZone}
      times={times}
    />
  );
}
