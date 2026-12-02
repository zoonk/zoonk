import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { formatClock } from "@zoonk/learn/_utils/clock";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { Drawing, TextLines } from "./drawing-kit";
import { Mono, SceneBar, WrongMark, getSceneCalendar } from "./scene-kit";

const WORKDAYS = 5;
/** Monday to Friday, counted from Sunday as 0. */
const WORKWEEK = Array.from({ length: WORKDAYS }, (_, index) => index + 1);
const DEAD_FROM = 3;
const VIDEO_WATCHED = 192_000;
const VIDEO_LENGTH = 4_360_000;
const COURSES = [0, 1, 2] as const;
const FADE_PER_COURSE = 0.2;
const CHAPTER = 1;
const HOUR_HEIGHT_REM = 2.75;

/** Study plan's pain: a plan written on Sunday, dead by Wednesday. */
export async function DeadPlan() {
  const [t, calendar] = await Promise.all([getExtracted(), getSceneCalendar()]);

  const days = WORKWEEK.map((weekday) => ({
    day: calendar.day(weekday),
    done: weekday < DEAD_FROM,
  }));

  return (
    <Drawing className="max-w-120">
      <div className="ring-border bg-card rotate-[-1.5deg] rounded-xl px-6 py-6 ring-1 ring-inset">
        <p className="text-lg font-semibold">{t("My study plan")}</p>
        <ul className="mt-4 flex flex-col">
          {days.map((item) => (
            <li className="flex h-11 items-center gap-4 border-b last:border-b-0" key={item.day}>
              <Mono className="w-10">{item.day}</Mono>
              <span className={cn("grow", !item.done && "opacity-40")}>
                <TextLines count={1} />
              </span>
              {item.done ? <DoneMark /> : <WrongMark className="size-4" />}
            </li>
          ))}
        </ul>
      </div>
    </Drawing>
  );
}

/** Short lessons' pain: an hour-long video, three minutes in. */
export async function LongVideo() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-lg">
      <div className="bg-muted flex aspect-video items-center justify-center rounded-xl">
        <span className="bg-background/80 flex size-16 items-center justify-center rounded-full">
          <span className="border-s-foreground ms-1 size-0 border-y-[0.75rem] border-s-[1.25rem] border-y-transparent" />
        </span>
      </div>
      <div className="mt-4">
        <SceneBar share={VIDEO_WATCHED / VIDEO_LENGTH} />
      </div>
      <div className="mt-2 flex justify-between">
        <Mono>{formatClock(VIDEO_WATCHED)}</Mono>
        <Mono>{formatClock(VIDEO_LENGTH)}</Mono>
      </div>
      <p className="text-muted-foreground mt-5 text-sm">{t("Lecture 4 of 38")}</p>
    </Drawing>
  );
}

/** Skip what you know's pain: the same first chapter, every time. */
export async function ChapterOneAgain() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-lg">
      <div className="flex flex-col gap-3">
        {COURSES.map((course) => (
          <div
            className="ring-border bg-card flex items-center gap-4 rounded-xl px-5 py-4 ring-1 ring-inset"
            key={course}
            style={{ opacity: 1 - course * FADE_PER_COURSE }}
          >
            <Mono className="text-foreground text-sm">{CHAPTER}</Mono>
            <span className="grow text-lg font-semibold">{t("Chapter 1: The basics")}</span>
            <Mono>{t("Again")}</Mono>
          </div>
        ))}
      </div>
    </Drawing>
  );
}

/** Study reminders' pain: the day fills up, and study falls off the end. */
export async function DayFillsUp() {
  const [t, calendar] = await Promise.all([getExtracted(), getSceneCalendar()]);

  const blocks = [
    { span: 3, text: t("Work") },
    { span: 1, text: t("Gym") },
    { span: 1, text: t("Dinner") },
    { span: 2, text: t("Errands") },
  ];

  return (
    <Drawing className="max-w-lg">
      <div className="flex flex-col gap-2">
        {blocks.map((block) => (
          <span
            className="bg-muted flex items-center rounded-lg px-4 text-base font-semibold"
            key={block.text}
            style={{ height: `${block.span * HOUR_HEIGHT_REM}rem` }}
          >
            {block.text}
          </span>
        ))}
        <span className="border-input text-muted-foreground flex h-11 translate-x-6 rotate-[4deg] items-center rounded-lg border border-dashed px-4 text-base font-semibold">
          {t("Study")}
        </span>
      </div>
      <div className="mt-4 flex justify-between">
        <Mono>{calendar.time("08:00")}</Mono>
        <Mono>{calendar.time("23:00")}</Mono>
      </div>
    </Drawing>
  );
}
