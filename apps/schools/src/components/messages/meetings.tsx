"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { cancelMeetingAction } from "@/lib/message-actions";
import { getTimeOfDay, showSchoolMoment } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type getMyMeetings } from "@zoonk/core/schools/messages/get-messages";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useNow } from "../today/use-now";
import { LAST_HOUR, MeetingWeek } from "./meeting-week";
import { OfferSheet } from "./offer-sheet";
import { type WeekHour } from "./to-evenings";

type Seen = Extract<Awaited<ReturnType<typeof getMyMeetings>>, { status: "ready" }>["data"];
type Meeting = Seen[number];

function isIn(one: WeekHour, other: WeekHour): boolean {
  return one.day === other.day && one.hour === other.hour;
}

/** One time somebody took or could: who comes, and what takes it out. */
function MeetingSheet({
  meetings,
  onClose,
  timeZone,
}: {
  /** Every one that starts in the hour they pressed. */
  meetings: readonly Meeting[];
  onClose: () => void;
  timeZone: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();
  const [first] = meetings;

  const show = (at: string) =>
    showSchoolMoment({ at, locale, role: "sentence", timeZone, weekday: true });

  return (
    <FormSheet
      action={null}
      busy={pending}
      onClose={onClose}
      onSubmit={onClose}
      title={first ? show(first.startsAt).day : ""}
    >
      <ul className="flex flex-col gap-1">
        {meetings.map(({ child, childId, id, startsAt, takenBy }) => (
          <li className="flex min-h-14 items-center gap-3" key={id}>
            <span className="min-w-18 shrink-0 font-semibold tabular-nums">
              {show(startsAt).time}
            </span>
            {child && childId && (
              <PersonFace isNamed person={{ id: childId, name: child }} size={36} />
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={child ? "font-medium" : "text-muted-foreground"}>
                {child ?? t({ description: "A time nobody took.", message: "Still free" })}
              </span>
              {takenBy && <span className="text-muted-foreground text-sm">{takenBy}</span>}
            </span>
            <Button
              disabled={pending}
              onClick={() => change(() => cancelMeetingAction({ slotId: id }), { onDone: onClose })}
              size="sm"
              variant="outline"
            >
              {t({
                description: "[button] A teacher stops offering a time to meet a family.",
                message: "Take out",
              })}
            </Button>
          </li>
        ))}
      </ul>
    </FormSheet>
  );
}

/** When a teacher can meet families: an hour pressed is one they offer, and a face is who comes. */
export function Meetings({
  asOf,
  classes,
  firstHour,
  times,
  timeZone,
}: {
  asOf: string;
  classes: readonly { id: string; name: string }[];
  /** The one their classes are over by. */
  firstHour: number;
  times: Seen;
  timeZone: string;
}) {
  const t = useExtracted();
  const now = new Date(useNow(asOf)).toISOString();
  const [weeksAhead, setWeeksAhead] = useState(0);
  const [picked, setPicked] = useState<readonly WeekHour[]>([]);
  const [opened, setOpened] = useState<WeekHour | null>(null);
  const [offering, setOffering] = useState<"other" | "picked" | null>(null);

  const toHour = (at: string): WeekHour => ({
    day: getIsoDay({ now: new Date(at), timeZone }),
    hour: Number(getTimeOfDay(at, timeZone).slice(0, 2)),
  });

  const { day: today, hour: hourNow } = toHour(now);
  const meetings = times.map((meeting) => ({ ...meeting, ...toHour(meeting.startsAt) }));
  const isTodayLeft = hourNow < LAST_HOUR || meetings.some(({ day }) => day === today);
  const first = isTodayLeft ? today : addIsoDays({ day: today, days: 1 });

  const press = (hour: WeekHour) =>
    setPicked((earlier) =>
      earlier.some((one) => isIn(one, hour))
        ? earlier.filter((one) => !isIn(one, hour))
        : [...earlier, hour],
    );

  return (
    <>
      <MeetingWeek
        firstHour={firstHour}
        from={addIsoDays({ day: first, days: weeksAhead * DAYS_PER_WEEK })}
        hourNow={hourNow}
        meetings={meetings}
        onNext={() => setWeeksAhead(weeksAhead + 1)}
        onOpen={setOpened}
        onPress={press}
        onPrevious={weeksAhead > 0 ? () => setWeeksAhead(weeksAhead - 1) : undefined}
        picked={picked}
        today={today}
      />
      <Button
        className="self-start"
        onClick={() => setOffering("other")}
        size="lg"
        variant="outline"
      >
        {t({
          description:
            "[button] A day and hours a teacher can meet families in, which the week on the page doesn't show. It's also the title of what it opens.",
          message: "Other hours",
        })}
      </Button>
      {picked.length > 0 && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton onClick={() => setOffering("picked")}>
              {t({
                description:
                  "[button] A teacher goes on with the hours they can meet families, to send them.",
                message: "Offer {count, plural, one {# hour} other {# hours}}",
                values: { count: picked.length },
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      )}
      {offering && (
        <OfferSheet
          classes={classes}
          hours={offering === "picked" ? picked : null}
          onClose={() => setOffering(null)}
          onOffered={() => {
            setOffering(null);

            if (offering === "picked") {
              setPicked([]);
            }
          }}
          today={today}
        />
      )}
      {opened && (
        <MeetingSheet
          meetings={times.filter(({ startsAt }) => isIn(toHour(startsAt), opened))}
          onClose={() => setOpened(null)}
          timeZone={timeZone}
        />
      )}
    </>
  );
}
