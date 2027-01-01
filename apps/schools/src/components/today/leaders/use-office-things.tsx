"use client";

import { getFamiliesWaitingPath } from "@/lib/school-paths";
import { getOwnTownPath } from "@/lib/town-paths";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useExtracted } from "next-intl";
import { findNotTaken } from "../find-not-taken";
import { nameSome } from "../name-some";
import { type WaitingSchool } from "../use-waiting-lines";
import { type Drawn, draw } from "./draw-thing";
import { type FamilyRequest, useRequestWords } from "./use-request-words";

/** What's about the school itself: its plans, its people and its town. */
export function useOfficeThings() {
  const t = useExtracted();

  const plansToRead = ({ plansToRead: count }: WaitingSchool): Drawn[] =>
    count === 0
      ? []
      : [
          draw({
            action: t({
              description: "[button] Opens the plans teachers sent.",
              message: "Read them",
            }),
            href: "/plans",
            picture: "plan",
            title: t({
              description: "Plans teachers sent, which somebody reads before their class.",
              message: "{count, plural, one {# plan to read} other {# plans to read}}",
              values: { count },
            }),
          }),
        ];

  const joinAsk = ({ joinAsks }: WaitingSchool): Drawn[] => {
    const [first] = joinAsks;

    if (!first) {
      return [];
    }

    const isOne = joinAsks.length === 1;

    return [
      draw({
        action: isOne
          ? t({
              description:
                "On a button. Opens who says they work at a school, to let them in or not.",
              message: "Answer {name}",
              values: { name: first.name },
            })
          : t({ description: "[button] Opens who it is about.", message: "See who" }),
        art: isOne ? (
          <PersonFace isNamed person={{ id: first.id, name: first.name }} size="88cqw" />
        ) : undefined,
        href: isOne ? `/people/invite?ask=${first.id}` : "/people/invite",
        picture: isOne ? undefined : "helpers",
        title: isOne
          ? t({
              description: "Somebody says they work at this school and asks to get in.",
              message: "{name} wants to join",
              values: { name: first.name },
            })
          : t({
              description: "People who say they work at this school and ask to get in.",
              message: "{count, number} people want to join",
              values: { count: joinAsks.length },
            }),
      }),
    ];
  };

  const townAsk = ({ id, townAsks }: WaitingSchool): Drawn[] =>
    townAsks.map(({ townName }) =>
      draw({
        action: t({
          description: "[button] Opens a question to answer yes or no.",
          message: "Answer",
        }),
        href: getOwnTownPath(id),
        picture: "school",
        title: t("Is your school part of {town}?", { town: townName }),
      }),
    );

  const late = ({ id, late: sent }: WaitingSchool): Drawn[] =>
    [...Map.groupBy(sent, ({ by }) => by)].map(([name, own]) =>
      draw({
        action: t({
          description: "[button] Opens what arrived from a teacher's phone.",
          message: "See what arrived",
        }),
        href: `/today/late?school=${id}`,
        line: nameSome([...new Set(own.map(({ className }) => className))]),
        picture: "classRecord",
        title: t({
          description:
            "Attendance or tests that arrived from a teacher's phone after they stopped working with the class. {name} is that teacher.",
          message: "Sent after {name}’s last day",
          values: { name },
        }),
      }),
    );

  const goneHelper = ({ goneHelper: name }: WaitingSchool): Drawn[] =>
    name === null
      ? []
      : [
          draw({
            action: t("Pick someone"),
            href: "/settings/talk",
            picture: "helpers",
            title: t({
              description:
                "To whoever runs a school. {name} was one of the adults students can ask to talk to, and doesn't work there anymore.",
              message: "Who can students ask for instead of {name}?",
              values: { name },
            }),
          }),
        ];

  const notTaken = (school: WaitingSchool, now: number): Drawn[] => {
    const found = findNotTaken({ now, school });

    return found
      ? [
          draw({
            action:
              found.names.length === 1
                ? t({
                    description:
                      "On a button. Opens one class, such as 6A, whose attendance nobody took.",
                    message: "Open {className}",
                    values: { className: found.names[0] ?? "" },
                  })
                : t({
                    description: "[button] Opens the classes it is about.",
                    message: "See which",
                  }),
            href: found.href,
            line: nameSome(found.names),
            picture: "classRecord",
            title: t({
              description: "Classes whose attendance nobody took yet.",
              message: "No attendance yet",
            }),
          }),
        ]
      : [];
  };

  return { goneHelper, joinAsk, late, notTaken, plansToRead, townAsk };
}

/** Whoever a family waits for, and what families asked the office to change. */
export function useFamilyThings() {
  const t = useExtracted();
  const sayRequest = useRequestWords();

  return ({
    requests,
    school: {
      families: { count, only },
      id,
    },
  }: {
    requests: readonly FamilyRequest[];
    school: WaitingSchool;
  }): Drawn[] => {
    const href = getFamiliesWaitingPath(id);
    const wrote = count - requests.length;

    return [
      ...requests
        .slice(0, 1)
        .map((request) =>
          draw({
            action: t({
              description: "On a button. Opens what a family asked the school to change.",
              message: "Answer {name}",
              values: { name: request.by },
            }),
            href,
            isNeeded: true,
            line: t("Asked by {name}", { name: request.by }),
            picture: request.what === "alert" ? "health" : "home",
            title: sayRequest(request),
          }),
        ),
      ...(wrote > 0
        ? [
            draw({
              action: only
                ? t({
                    description: "[button] Opens what a family wrote.",
                    message: "Read the message",
                  })
                : t({ description: "[button] Opens who it is about.", message: "See who" }),
              href: only?.isMine ? `/messages/${only.id}` : href,
              picture: "message",
              title: only
                ? t({
                    description: "A family that wrote to the school and waits for an answer.",
                    message: "{child}’s family wrote",
                    values: { child: only.children.join(", ") },
                  })
                : t({
                    description: "Families who wrote to the school and wait for an answer.",
                    message:
                      "{count, plural, one {# family is waiting} other {# families are waiting}}",
                    values: { count: wrote },
                  }),
            }),
          ]
        : []),
    ];
  };
}
