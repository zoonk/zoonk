"use client";

import {
  getClassKeysPath,
  getFamiliesWaitingPath,
  getNotTakenPath,
  getRollPath,
} from "@/lib/school-paths";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import {
  ClipboardClockIcon,
  ClipboardListIcon,
  EarIcon,
  FileTextIcon,
  HeartHandshakeIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageCircleIcon,
  ShieldAlertIcon,
  UserXIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type PrivateCount, usePrivateCounts } from "./use-private-counts";
import { type LineKind, WAITING_ORDER } from "./waiting-order";

/** Everything of one school that may wait for this person today. A part is empty where it isn't theirs. */
export type WaitingSchool = {
  /** Students who aren't here and nobody said why, and whether one of them can't be found. */
  absent: { count: number; isAlarm: boolean };
  crest: { color: string | null; crestUrl: string | null; name: string };
  /** Families who asked for something, and whom nobody read since yesterday. */
  families: number;
  /** Someone students could ask for, who doesn't work there anymore. */
  goneHelper: string | null;
  guessedAt: { classId: string; className: string }[];
  id: string;
  /** Attendance a phone sent after its person left. */
  late: { by: string; className: string }[];
  lockedOut: { classId: string; className: string; name: string }[];
  notTaken: Pick<SchoolDay, "today" | "untaken">;
  /** Plans teachers sent, where somebody reads them before class. */
  plansToRead: number;
  /** Whose order the page follows. */
  reads: keyof typeof WAITING_ORDER;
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
  school: WaitingSchool["crest"] | null;
  title: string;
};

const MOST_NAMED = 3;

function nameSome(names: readonly string[]): string {
  const more = names.length - MOST_NAMED;
  return [names.slice(0, MOST_NAMED).join(", "), more > 0 && `+${more}`].filter(Boolean).join(" ");
}

type Drawn = Omit<WaitingLine, "key" | "kind" | "school">;

function useDrawLines() {
  const t = useExtracted();

  const open = t({ description: "[open-action] Opens what waits for someone.", message: "Open" });

  const countClasses = (count: number) =>
    t("{count, plural, one {# class} other {# classes}}", { count });

  const countStudents = (count: number) =>
    t("{count, plural, one {# student} other {# students}}", { count });

  const ask = ({ asks, schoolId }: PrivateCount): Drawn[] =>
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

  const absent = ({ absent: { count }, id }: WaitingSchool): Drawn[] =>
    count === 0
      ? []
      : [
          {
            action: t({ description: "[button] Opens who isn't at school.", message: "See who" }),
            end: String(count),
            href: `/absences?school=${id}`,
            icon: UserXIcon,
            quantity: countStudents(count),
            title: t({
              description: "Students who aren't here and nobody said why.",
              message: "Not here, and nobody said why",
            }),
          },
        ];

  const families = ({ families: count, id }: WaitingSchool): Drawn[] =>
    count === 0
      ? []
      : [
          {
            action: open,
            end: String(count),
            href: getFamiliesWaitingPath(id),
            icon: MessageCircleIcon,
            quantity: t("{count, plural, one {# family} other {# families}}", { count }),
            title: t({
              description: "Families who wrote to the school or asked for something.",
              message: "Waiting for an answer",
            }),
          },
        ];

  const talk = ({ schoolId, talks }: PrivateCount): Drawn[] =>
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

  const goneHelper = ({ goneHelper: name }: WaitingSchool): Drawn[] =>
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

  const guessedAt = ({ guessedAt: classes }: WaitingSchool): Drawn[] =>
    classes.map(({ classId, className }) => ({
      action: open,
      end: className,
      href: getClassKeysPath(classId),
      icon: ShieldAlertIcon,
      quantity: null,
      title: t("Too many wrong tries to log in today"),
    }));

  const lockedOut = ({ lockedOut: students }: WaitingSchool): Drawn[] =>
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

  const notTaken = (school: WaitingSchool, now: number): Drawn[] => {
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

  return { absent, ask, families, goneHelper, guessedAt, lockedOut, notTaken, talk };
}

function useDrawTheRest() {
  const t = useExtracted();
  const open = t({ description: "[open-action] Opens what waits for someone.", message: "Open" });

  const late = ({ id, late: sent }: WaitingSchool): Drawn[] =>
    [...Map.groupBy(sent, ({ by }) => by)].map(([name, own]) => ({
      action: open,
      end: nameSome([...new Set(own.map(({ className }) => className))]),
      href: `/today/late?school=${id}`,
      icon: ClipboardClockIcon,
      quantity: null,
      title: t({
        description:
          "Attendance that arrived from a teacher's phone after they stopped working with the class. {name} is that teacher.",
        message: "Attendance sent after {name}’s last day",
        values: { name },
      }),
    }));

  const plansToRead = ({ plansToRead: count }: WaitingSchool): Drawn[] =>
    count === 0
      ? []
      : [
          {
            action: open,
            end: String(count),
            href: "/plans",
            icon: FileTextIcon,
            quantity: t("{count, plural, one {# lesson plan} other {# lesson plans}}", { count }),
            title: t("Plans to read"),
          },
        ];

  return { late, plansToRead };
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
  const drawRest = useDrawTheRest();

  const lines = schools.flatMap((school) => {
    const absent = draw.absent(school);

    const own = latest.filter(({ schoolId }) => schoolId === school.id);

    const drawn: Record<LineKind, Drawn[]> = {
      absent: school.absent.isAlarm ? [] : absent,
      ask: own.flatMap((one) => draw.ask(one)),
      families: draw.families(school),
      goneHelper: draw.goneHelper(school),
      guessedAt: draw.guessedAt(school),
      late: drawRest.late(school),
      lockedOut: draw.lockedOut(school),
      missing: school.absent.isAlarm ? absent : [],
      notTaken: draw.notTaken(school, now),
      plansToRead: drawRest.plansToRead(school),
      talk: own.flatMap((one) => draw.talk(one)),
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
