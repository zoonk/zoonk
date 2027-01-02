"use client";

import { getAbsencesPath } from "@/lib/absence-paths";
import { getClassKeysPath } from "@/lib/class-paths";
import { useExtracted } from "next-intl";
import { type PrivateCount } from "../use-private-counts";
import { type WaitingSchool } from "../use-waiting-lines";
import { type Drawn, draw } from "./draw-thing";

/** What's about students: who asked for this person, who's away, and who can't get in. */
export function useStudentThings() {
  const t = useExtracted();

  const ask = ({ asks, schoolId }: PrivateCount): Drawn[] =>
    asks === 0
      ? []
      : [
          draw({
            action: t({
              description: "[button] Opens who asked for this person.",
              message: "See who",
            }),
            href: `/asks?school=${schoolId}`,
            isNeeded: true,
            picture: "askAdult",
            title: t({
              description: "To an adult at school whom students asked for.",
              message: "{count, plural, one {A student needs you} other {# students need you}}",
              values: { count: asks },
            }),
          }),
        ];

  const absent = ({ absent: { count, only }, id }: WaitingSchool): Drawn[] =>
    count === 0
      ? []
      : [
          draw({
            action: t({ description: "[button] Opens who isn't at school.", message: "See who" }),
            href: getAbsencesPath(id),
            isNeeded: true,
            line: only?.className,
            picture: "unknown",
            title: only
              ? t({
                  description: "A child isn't at school and nobody said why.",
                  message: "Where is {name}?",
                  values: { name: only.name },
                })
              : t({
                  description: "Children who aren't at school, whom nobody explained yet.",
                  message: "{count, number} away, and nobody knows why",
                  values: { count },
                }),
          }),
        ];

  const talk = ({ schoolId, talks }: PrivateCount): Drawn[] =>
    talks === 0
      ? []
      : [
          draw({
            action: t({
              description: "[button] Opens whom a school's team talks about this week.",
              message: "See who",
            }),
            href: `/people/talks?school=${schoolId}`,
            picture: "talk",
            title: t({
              description: "Students the school's team talks about in its weekly meeting.",
              message:
                "{count, plural, one {# student to talk about} other {# students to talk about}}",
              values: { count: talks },
            }),
          }),
        ];

  const guessedAt = ({ guessedAt: classes }: WaitingSchool): Drawn[] =>
    classes.map(({ classId, className }) =>
      draw({
        action: t({ description: "[button] Opens who it is about.", message: "See who" }),
        href: getClassKeysPath(classId),
        line: className,
        picture: "loginCode",
        title: t("Too many wrong tries to log in today"),
      }),
    );

  const lockedOut = ({ lockedOut: students }: WaitingSchool): Drawn[] =>
    [...Map.groupBy(students, ({ classId }) => classId)].map(([classId, own]) =>
      draw({
        action:
          own.length === 1
            ? t({
                description: "[button] Opens how a student logs in, to let them in again.",
                message: "Help {name}",
                values: { name: own[0]?.name ?? "" },
              })
            : t({ description: "[button] Opens who it is about.", message: "See who" }),
        href: getClassKeysPath(classId),
        line: own[0]?.className,
        picture: "loginCard",
        title:
          own.length === 1
            ? t("{name} can’t log in", { name: own[0]?.name ?? "" })
            : t("{count, plural, one {# student} other {# students}} can’t log in", {
                count: own.length,
              }),
      }),
    );

  return { absent, ask, guessedAt, lockedOut, talk };
}
