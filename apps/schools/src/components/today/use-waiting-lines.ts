"use client";

import { getClassKeysPath } from "@/lib/class-paths";
import { getNotTakenPath, getRollPath } from "@/lib/school-paths";
import { type SeenFamiliesWaiting } from "@zoonk/core/schools/today/see-families-waiting";
import {
  ClipboardListIcon,
  EarIcon,
  HeartHandshakeIcon,
  KeyRoundIcon,
  type LucideIcon,
  ShieldAlertIcon,
  UserXIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { nameSome } from "./name-some";
import {
  useDrawFamilies,
  useDrawJoinAsks,
  useDrawLate,
  useDrawPlans,
  useDrawTownAsks,
} from "./use-office-lines";
import { type PrivateCount, usePrivateCounts } from "./use-private-counts";
import { type LineKind, type SchoolLineKind, WAITING_ORDER } from "./waiting-order";

type WaitingFamily = SeenFamiliesWaiting["waiting"][number];

/** Everything of one school that may wait for this person today. A part is empty where it isn't theirs. */
export type WaitingSchool = {
  /** Students who aren't here and still have to be found out about, and whether one of them can't be found. */
  absent: {
    count: number;
    isAlarm: boolean;
    /** The one it's about, when it's all there is. */
    only: { className: string | null; name: string } | null;
  };
  crest: { color: string | null; crestUrl: string | null; name: string };
  families: {
    /** Families who asked for something, and whom nobody read since yesterday. */
    count: number;
    /** The one message that waits, when it's all there is. */
    only: WaitingFamily | null;
    today: string;
  };
  /** Someone students could ask for, who doesn't work there anymore. */
  goneHelper: string | null;
  guessedAt: { classId: string; className: string }[];
  id: string;
  /** Who says they work here, for whoever may invite them. */
  joinAsks: { id: string; name: string }[];
  /** What a phone sent after its person left. */
  late: { by: string; className: string }[];
  lockedOut: { classId: string; className: string; name: string }[];
  /** Every time of today nobody took, where the page doesn't show the school's day itself. */
  notTaken: {
    today: string;
    untaken: { classId: string; className: string; lateAt: string; slot: number }[];
  };
  /** Plans teachers sent, where somebody reads them before class. */
  plansToRead: number;
  /** Whose order the page follows. */
  reads: keyof typeof WAITING_ORDER;
  /** Towns that say this school is one of theirs, for whoever may answer. */
  townAsks: { townId: string; townName: string }[];
};

export type WaitingLine = {
  action: string;
  /** Which class, or how many. */
  end: string | null;
  href: string;
  icon: LucideIcon;
  key: string;
  kind: LineKind;
  /** How much of it there is, said big when it comes first. */
  quantity: string | null;
  /** The last day for it, where it has one. */
  until?: string;
  /** A family's message that somebody else has to open: one press asks them to. */
  remind?: Pick<WaitingFamily, "canRemind" | "id" | "remindedOn"> & {
    schoolId: string;
    today: string;
  };
  school: WaitingSchool["crest"] | null;
  title: string;
};

export type DrawnLine = Omit<WaitingLine, "key" | "kind" | "school">;

function useDrawLines() {
  const t = useExtracted();

  const open = t({ description: "[open-action] Opens what waits for someone.", message: "Open" });

  const countClasses = (count: number) =>
    t("{count, plural, one {# class} other {# classes}}", { count });

  const countStudents = (count: number) =>
    t("{count, plural, one {# student} other {# students}}", { count });

  const ask = ({ asks, schoolId }: PrivateCount): DrawnLine[] =>
    asks === 0
      ? []
      : [
          {
            action: t({
              description: "[button] Opens who asked for this person.",
              message: "See who",
            }),
            end: null,
            href: `/asks?school=${schoolId}`,
            icon: HeartHandshakeIcon,
            quantity: null,
            title: t({
              description: "To an adult at school whom students asked for.",
              message: "{count, plural, one {A student needs you} other {# students need you}}",
              values: { count: asks },
            }),
          },
        ];

  const absent = ({ absent: { count, only }, id }: WaitingSchool): DrawnLine[] =>
    count === 0
      ? []
      : [
          {
            action: only
              ? open
              : t({ description: "[button] Opens who isn't at school.", message: "See who" }),
            end: only ? only.className : String(count),
            href: `/absences?school=${id}`,
            icon: UserXIcon,
            quantity: only ? null : countStudents(count),
            title: only
              ? t({
                  description:
                    "The one student the school still has to find out about: nobody said why they're away, or they were to come later and didn't yet.",
                  message: "{name} isn’t here",
                  values: { name: only.name },
                })
              : t({
                  description:
                    "Students the school still has to find out about: nobody said why they're away, or they were to come later and didn't yet.",
                  message: "No word yet",
                }),
          },
        ];

  const talk = ({ schoolId, talks }: PrivateCount): DrawnLine[] =>
    talks === 0
      ? []
      : [
          {
            action: open,
            end: String(talks),
            href: `/people/talks?school=${schoolId}`,
            icon: EarIcon,
            quantity: countStudents(talks),
            title: t({
              description: "Students the school's team talks about in its weekly meeting.",
              message: "To talk about this week",
            }),
          },
        ];

  const goneHelper = ({ goneHelper: name }: WaitingSchool): DrawnLine[] =>
    name === null
      ? []
      : [
          {
            action: t("Pick someone"),
            end: null,
            href: "/settings/talk",
            icon: HeartHandshakeIcon,
            quantity: null,
            title: t({
              description:
                "To whoever runs a school. {name} was one of the adults students can ask to talk to, and doesn't work there anymore.",
              message: "Who can students ask for instead of {name}?",
              values: { name },
            }),
          },
        ];

  const guessedAt = ({ guessedAt: classes }: WaitingSchool): DrawnLine[] =>
    classes.map(({ classId, className }) => ({
      action: open,
      end: className,
      href: getClassKeysPath(classId),
      icon: ShieldAlertIcon,
      quantity: null,
      title: t("Too many wrong tries to log in today"),
    }));

  const lockedOut = ({ lockedOut: students }: WaitingSchool): DrawnLine[] =>
    [...Map.groupBy(students, ({ classId }) => classId)].map(([classId, own]) => ({
      action: open,
      end: own[0]?.className ?? null,
      href: getClassKeysPath(classId),
      icon: KeyRoundIcon,
      quantity: null,
      title:
        own.length === 1
          ? t("{name} can’t log in", { name: own[0]?.name ?? "" })
          : t("{count, plural, one {# student} other {# students}} can’t log in", {
              count: own.length,
            }),
    }));

  const notTaken = (school: WaitingSchool, now: number): DrawnLine[] => {
    const { today, untaken } = school.notTaken;
    const overdue = untaken.filter(({ lateAt }) => Date.parse(lateAt) <= now);
    const names = [...new Set(overdue.map(({ className }) => className))];
    const [first] = overdue;

    return first
      ? [
          {
            action: open,
            end: nameSome(names),
            href:
              names.length === 1
                ? getRollPath({ classId: first.classId, day: today, slot: first.slot })
                : getNotTakenPath(school.id),
            icon: ClipboardListIcon,
            quantity: countClasses(names.length),
            title: t("Attendance not taken"),
          },
        ]
      : [];
  };

  return { absent, ask, goneHelper, guessedAt, lockedOut, notTaken, talk };
}

/** What waits for this person in every school, the most urgent first. */
export function useWaitingLines({
  counts,
  now,
  schools,
}: {
  /** Read apart from the rest and never kept. Null for whoever has none of it. */
  counts: Promise<PrivateCount[]> | null;
  now: number;
  schools: readonly WaitingSchool[];
}): WaitingLine[] {
  const latest = usePrivateCounts(counts);
  const draw = useDrawLines();
  const drawFamilies = useDrawFamilies();
  const drawPlans = useDrawPlans();
  const drawJoinAsks = useDrawJoinAsks();
  const drawLate = useDrawLate();
  const drawTownAsks = useDrawTownAsks();

  const lines = schools.flatMap((school) => {
    const absent = draw.absent(school);

    const own = latest.filter(({ schoolId }) => schoolId === school.id);

    const drawn: Record<SchoolLineKind, DrawnLine[]> = {
      absent: school.absent.isAlarm ? [] : absent,
      ask: own.flatMap((one) => draw.ask(one)),
      families: drawFamilies(school),
      goneHelper: draw.goneHelper(school),
      guessedAt: draw.guessedAt(school),
      joinAsk: drawJoinAsks(school),
      late: drawLate(school),
      lockedOut: draw.lockedOut(school),
      missing: school.absent.isAlarm ? absent : [],
      notTaken: draw.notTaken(school, now),
      plansToRead: drawPlans(school),
      talk: own.flatMap((one) => draw.talk(one)),
      townAsk: drawTownAsks(school),
    };

    return WAITING_ORDER[school.reads].flatMap((kind, rank) =>
      drawn[kind].map((line, index) => ({
        ...line,
        key: `${school.id}:${kind}:${index}`,
        kind,
        rank,
        school: schools.length > 1 ? school.crest : null,
      })),
    );
  });

  return lines.toSorted((a, b) => a.rank - b.rank);
}
