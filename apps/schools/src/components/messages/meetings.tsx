"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { useMeetingWays } from "@/components/family/meeting-place";
import { cancelMeetingAction, offerMeetingsAction } from "@/lib/message-actions";
import { getTimeOfDay, showSchoolMoment } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type getMyMeetings } from "@zoonk/core/schools/messages/get-messages";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MeetingWeek, type WeekHour } from "./meeting-week";
import { toEvenings } from "./to-evenings";

type Seen = Extract<Awaited<ReturnType<typeof getMyMeetings>>, { status: "ready" }>["data"];
type Meeting = Seen[number];
type Way = Meeting["how"];

const WEEK = 7;
/** In minutes. */
// oxlint-disable-next-line no-magic-numbers -- Each is the length a teacher picks by its own number.
const LENGTHS = [10, 15, 20, 30] as const;
const WAYS = ["inPerson", "phone", "video"] as const satisfies Way[];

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

/** Whom the hours are for, how long each talk is and where, all filled in already. */
function OfferSheet({
  classes,
  hours,
  onClose,
  onOffered,
}: {
  classes: readonly { id: string; name: string }[];
  hours: readonly WeekHour[];
  onClose: () => void;
  onOffered: () => void;
}) {
  const t = useExtracted();
  const ways = useMeetingWays();
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [minutes, setMinutes] = useState<number>(LENGTHS[0]);
  const [how, setHow] = useState<Way>("inPerson");
  const [place, setPlace] = useState("");
  const className = classes.find(({ id }) => id === classId)?.name ?? "";

  const { change, pending } = useChange({
    needsLink: t("Paste the video’s link"),
    noTimes: t("No time fits there. Look at the hours again."),
  });

  const offer = () =>
    change(
      () =>
        offerMeetingsAction({
          classId,
          evenings: toEvenings(hours),
          how,
          minutes,
          personIds: null,
          place: how === "phone" ? null : place || null,
        }),
      {
        onDone: () => {
          onOffered();
          showSuccessToast(t("Families can pick a time now"));
        },
      },
    );

  return (
    <FormSheet
      action={t({
        description:
          "[to-class] On a button. A teacher sends the hours they can meet to a class, such as 7B.",
        message: "Send to {className}",
        values: { className },
      })}
      busy={pending}
      canSave={classId !== "" && (how !== "video" || place !== "")}
      onClose={onClose}
      onSubmit={offer}
      title={t({
        description: "How many hours a teacher can meet families in.",
        message: "{count, plural, one {# hour} other {# hours}}",
        values: { count: hours.length },
      })}
    >
      {classes.length > 1 && (
        <Choices label={t("Class")}>
          {classes.map(({ id, name }) => (
            <Toggle
              key={id}
              onPressedChange={() => setClassId(id)}
              pressed={id === classId}
              size="lg"
              variant="outline"
            >
              {name}
            </Toggle>
          ))}
        </Choices>
      )}
      <Choices label={t("Each talk")}>
        {LENGTHS.map((length) => (
          <Toggle
            key={length}
            onPressedChange={() => setMinutes(length)}
            pressed={length === minutes}
            size="lg"
            variant="outline"
          >
            {t("{minutes, number} min", { minutes: length })}
          </Toggle>
        ))}
      </Choices>
      <Choices label={t("How")}>
        {WAYS.map((way) => (
          <Toggle
            key={way}
            onPressedChange={() => setHow(way)}
            pressed={way === how}
            size="lg"
            variant="outline"
          >
            {ways[way]}
          </Toggle>
        ))}
      </Choices>
      {how !== "phone" && (
        <TextField
          inputMode={how === "video" ? "url" : "text"}
          label={how === "video" ? t("Video link") : t("Room")}
          onChange={setPlace}
          value={place}
        />
      )}
    </FormSheet>
  );
}

/** When a teacher can meet families: an hour pressed is one they offer, and a face is who comes. */
export function Meetings({
  classes,
  firstHour,
  times,
  timeZone,
  tomorrow,
}: {
  classes: readonly { id: string; name: string }[];
  /** The one their classes are over by. */
  firstHour: number;
  times: Seen;
  timeZone: string;
  tomorrow: string;
}) {
  const t = useExtracted();
  const [weeksAhead, setWeeksAhead] = useState(0);
  const [picked, setPicked] = useState<readonly WeekHour[]>([]);
  const [opened, setOpened] = useState<WeekHour | null>(null);
  const [isOffering, setIsOffering] = useState(false);

  const toHour = ({ startsAt }: Meeting): WeekHour => ({
    day: getIsoDay({ now: new Date(startsAt), timeZone }),
    hour: Number(getTimeOfDay(startsAt, timeZone).slice(0, 2)),
  });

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
        from={addIsoDays({ day: tomorrow, days: weeksAhead * WEEK })}
        meetings={times.map((meeting) => ({ ...meeting, ...toHour(meeting) }))}
        onNext={() => setWeeksAhead(weeksAhead + 1)}
        onOpen={setOpened}
        onPress={press}
        onPrevious={weeksAhead > 0 ? () => setWeeksAhead(weeksAhead - 1) : undefined}
        picked={picked}
      />
      {picked.length > 0 && (
        <BottomBar>
          <BottomBarActions>
            <EnterButton onClick={() => setIsOffering(true)}>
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
      {isOffering && (
        <OfferSheet
          classes={classes}
          hours={picked}
          onClose={() => setIsOffering(false)}
          onOffered={() => {
            setIsOffering(false);
            setPicked([]);
          }}
        />
      )}
      {opened && (
        <MeetingSheet
          meetings={times.filter((meeting) => isIn(toHour(meeting), opened))}
          onClose={() => setOpened(null)}
          timeZone={timeZone}
        />
      )}
    </>
  );
}
