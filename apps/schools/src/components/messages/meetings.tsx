"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { useMeetingWays } from "@/components/family/meeting-times";
import { cancelMeetingAction, offerMeetingsAction } from "@/lib/message-actions";
import { getTimeOfDay, showSchoolMoment } from "@/lib/school-clock";
import { useChange } from "@/lib/use-change";
import { type getMyMeetings } from "@zoonk/core/schools/messages/get-messages";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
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

/**
 * A teacher's week with families: an hour pressed is one they offer, and a face is who comes. What's pressed goes to
 * the class named on the button.
 */
export function Meetings({
  classes,
  times,
  timeZone,
  tomorrow,
}: {
  classes: readonly { id: string; name: string }[];
  times: Seen;
  timeZone: string;
  tomorrow: string;
}) {
  const t = useExtracted();
  const ways = useMeetingWays();
  const [weeksAhead, setWeeksAhead] = useState(0);
  const [picked, setPicked] = useState<readonly WeekHour[]>([]);
  const [opened, setOpened] = useState<WeekHour | null>(null);
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [minutes, setMinutes] = useState<number>(LENGTHS[0]);
  const [how, setHow] = useState<Way>("inPerson");
  const [place, setPlace] = useState("");

  const { change, pending } = useChange({
    needsLink: t("Paste the video’s link"),
    noTimes: t("No time fits there. Look at the hours again."),
  });

  const toHour = ({ startsAt }: Meeting): WeekHour => ({
    day: getIsoDay({ now: new Date(startsAt), timeZone }),
    hour: Number(getTimeOfDay(startsAt, timeZone).slice(0, 2)),
  });

  const from = addIsoDays({ day: tomorrow, days: weeksAhead * WEEK });
  const className = classes.find(({ id }) => id === classId)?.name ?? "";

  const press = (hour: WeekHour) =>
    setPicked((earlier) =>
      earlier.some((one) => isIn(one, hour))
        ? earlier.filter((one) => !isIn(one, hour))
        : [...earlier, hour],
    );

  const offer = () =>
    change(
      () =>
        offerMeetingsAction({
          classId,
          evenings: toEvenings(picked),
          how,
          minutes,
          personIds: null,
          place: place || null,
        }),
      {
        onDone: () => {
          setPicked([]);
          showSuccessToast(t("Families can pick a time now"));
        },
      },
    );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {classes.length > 1 && (
          <NativeSelect
            aria-label={t("Class")}
            onChange={(event) => setClassId(event.target.value)}
            value={classId}
          >
            {classes.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <NativeSelect
          aria-label={t("Each talk")}
          onChange={(event) => setMinutes(Number(event.target.value))}
          value={minutes}
        >
          {LENGTHS.map((length) => (
            <NativeSelectOption key={length} value={length}>
              {t("{minutes, number} min", { minutes: length })}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("How")}
          onChange={(event) => setHow(WAYS.find((way) => way === event.target.value) ?? "inPerson")}
          value={how}
        >
          {WAYS.map((way) => (
            <NativeSelectOption key={way} value={way}>
              {ways[way]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {how !== "phone" && picked.length > 0 && (
        <div className="max-w-sm">
          <TextField
            inputMode={how === "video" ? "url" : "text"}
            label={how === "video" ? t("Video link") : t("Room")}
            onChange={setPlace}
            value={place}
          />
        </div>
      )}
      <MeetingWeek
        from={from}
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
            <EnterButton
              busy={pending}
              disabled={!classId || (how === "video" && place === "")}
              enter="off"
              onClick={offer}
            >
              {t({
                description:
                  "[button] A teacher offers hours to meet to every family of a class, such as 7B.",
                message: "Offer {count, plural, one {# hour} other {# hours}} to {className}",
                values: { className, count: picked.length },
              })}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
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
