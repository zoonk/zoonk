"use client";

import { showNearDay, showPastDay } from "@/lib/school-clock";
import { getClassPath, getRollPath } from "@/lib/school-paths";
import { type StuckToday } from "@zoonk/core/schools/day/get-stuck-today";
import { type Today, type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type PlanNews } from "@zoonk/core/schools/teaching/plan-news";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { type PictureKind, getKindPicture, getSubjectPicture } from "../look/kind-stickers";
import { type WaitingThing } from "../look/waiting-cards";
import { getMeetingKey } from "./pick-now";
import { useContentThings } from "./use-content-things";
import { type WaitingLine } from "./use-waiting-lines";
import { type LineKind } from "./waiting-order";

/** A circle in a card's picture, which follows its room. */
const ART_SIZE = "88cqw";

const LINE_PICTURES = {
  absent: "call",
  ask: "askAdult",
  families: "message",
  goneHelper: "helpers",
  guessedAt: "loginCode",
  joinAsk: "loginCard",
  late: "hours",
  lockedOut: "loginCode",
  missing: "call",
  notTaken: "hours",
  plansToRead: "plan",
  roundTest: "test",
  talk: "talk",
  townAsk: "school",
} as const satisfies Readonly<Record<LineKind, PictureKind>>;

export function getLinePicture({ kind }: Pick<WaitingLine, "kind">) {
  return getKindPicture(LINE_PICTURES[kind]);
}

/** One of the classes nobody said "Done" for, on its day. */
export type OwedRoll = {
  classId: string;
  className: string;
  day: string;
  schoolId: string;
  slot: number | undefined;
};

/** Everything that waits for this person as one list of the same cards: what's urgent, then their own classes. */
export function useWaitingThings({
  crestOf,
  dayAt,
  lines,
  meetings,
  news,
  onFinish,
  owed,
  stuck,
  today,
  unsaid,
}: {
  crestOf: (one: { schoolId: string }) => Today["schools"][number] | null;
  dayAt: (schoolId: string) => string;
  lines: readonly WaitingLine[];
  /** On now beside the one the page is about, at another school. */
  meetings: readonly TodayMeeting[];
  news: readonly PlanNews[];
  /** Opens the question of a class that's over. */
  onFinish: (meeting: TodayMeeting) => void;
  owed: readonly OwedRoll[];
  stuck: readonly StuckToday[];
  today: Pick<Today, "fixedTests" | "newcomers" | "toCheck">;
  unsaid: readonly TodayMeeting[];
}): WaitingThing[] {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();

  const takeAttendance = t("Take attendance");

  const showOwedDay = ({ day, schoolId }: OwedRoll) => {
    const onDay = dayAt(schoolId);

    return day === onDay
      ? showNearDay({ day, locale, today: onDay })
      : showPastDay({ day, locale, today: onDay });
  };

  return [
    ...lines.map(({ end, href, key, kind, quantity, school, title, until }): WaitingThing => ({
      crest: school,
      key,
      line: until ?? quantity ?? end,
      // Opening who asked for somebody is written down, so its page is never fetched ahead.
      open: kind === "ask" ? { onClick: () => router.push(href) } : { href },
      picture: getLinePicture({ kind }),
      title,
    })),
    ...meetings.map((meeting): WaitingThing => {
      const { classId, className, day, roll, starts } = meeting;

      return {
        art: <ClassCircle isNamed name={className} size={ART_SIZE} state="now" />,
        crest: crestOf(meeting),
        key: getMeetingKey(meeting),
        line: [className, starts && formatClockTime({ locale, time: starts })]
          .filter(Boolean)
          .join(", "),
        open: {
          href:
            roll && !roll.taken
              ? getRollPath({ classId, day, slot: roll.slot })
              : getClassPath(classId),
        },
        title: roll && !roll.taken ? takeAttendance : className,
      };
    }),
    ...owed.map((one): WaitingThing => ({
      art: <ClassCircle isNamed name={one.className} size={ART_SIZE} state="untaken" />,
      crest: crestOf(one),
      key: `${one.classId}:${one.day}:${one.slot}`,
      line: `${one.className}, ${showOwedDay(one)}`,
      open: { href: getRollPath(one) },
      title: takeAttendance,
    })),
    ...unsaid.map((meeting): WaitingThing => {
      const { className, languages, plans, subjectKey } = meeting;

      return {
        crest: crestOf(meeting),
        key: `${getMeetingKey(meeting)}:finish`,
        line: className,
        open: { onClick: () => onFinish(meeting) },
        picture: plans[0]?.picture ?? getSubjectPicture({ languages, subjectKey }),
        title: t({
          description: "Asked to a teacher at the end of a class, about what was planned for it.",
          message: "Did you finish?",
        }),
      };
    }),
    ...useContentThings({ crestOf, news, stuck, today }),
  ];
}
