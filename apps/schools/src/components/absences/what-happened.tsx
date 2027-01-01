"use client";

import { showPastDay, showTimeOfDay } from "@/lib/school-clock";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { useChoiceNames } from "./family-said";

type Happened = WaitingAbsence["story"][number];

function useStepWords({ className, firstName }: Pick<WaitingAbsence, "className" | "firstName">) {
  const t = useExtracted();
  const choices = useChoiceNames();
  const inClass = className ?? "";

  const quote = (words: string) =>
    t({
      description: "Words somebody wrote, between the quotation marks of the page's language.",
      message: "“{words}”",
      values: { words },
    });

  return ({ adult, by, choice, step, words }: Happened): string => {
    const [caller, called] = [by ?? "", adult ?? ""];

    switch (step) {
      case "alarm":
        return t("Nobody knows where {name} is", { name: firstName });
      case "announced":
      case "answered":
        return [
          t({
            description: "Who said something about a child, before what they said.",
            message: "{name}:",
            values: { name: adult ?? caller },
          }),
          choice && choices[choice],
          words && quote(words),
        ]
          .filter(Boolean)
          .join(" ");
      case "away":
        return t({
          description: "A class marked a child as away.",
          message: "Away from {class}",
          values: { class: inClass },
        });
      case "calling":
        return t({
          description: "Somebody at school called one of a child's adults.",
          message: "{by} called {adult}",
          values: { adult: called, by: caller },
        });
      case "explained":
        return t("The attendance says why");
      case "found":
        return [
          t({
            description: "Who said something about a child, before what they said.",
            message: "{name}:",
            values: { name: caller },
          }),
          words && quote(words),
        ]
          .filter(Boolean)
          .join(" ");
      case "here":
        return t({
          description: "A class marked a child as at school.",
          message: "Here in {class}",
          values: { class: inClass },
        });
      case "noAnswer":
        return t({
          description: "One of a child's adults didn't pick up the school's call.",
          message: "{adult} didn’t answer {by}",
          values: { adult: called, by: caller },
        });
      case "outdated":
        return t({
          description:
            "A family said when their child would be at school, and that time went by without the child.",
          message: "{name} didn’t come",
          values: { name: firstName },
        });
      case "reached":
        return t({
          description: "Somebody at school talked on the phone with one of a child's adults.",
          message: "{by} talked to {adult}",
          values: { adult: called, by: caller },
        });
      default:
        return step satisfies never;
    }
  };
}

/** Everything done about one child who's away, the newest first. */
export function WhatHappened({
  absence: { className, firstName, story },
  timeZone,
  today,
}: {
  absence: WaitingAbsence;
  timeZone: string;
  today: string;
}) {
  const locale = useAppLocale();
  const say = useStepWords({ className, firstName });

  const showWhen = (at: string) => {
    const day = getIsoDay({ now: new Date(at), timeZone });
    const time = showTimeOfDay({ at, locale, timeZone });
    return day === today ? time : `${showPastDay({ day, locale, today })}, ${time}`;
  };

  return (
    <ListGroup>
      {story.toReversed().map((one, index) => (
        <PictureRow
          art={
            one.by && one.byId ? (
              <PersonFace isNamed person={{ id: one.byId, name: one.by }} size="100cqw" />
            ) : (
              <ClassCircle isNamed name={className ?? "–"} size="100%" />
            )
          }
          // oxlint-disable-next-line react/no-array-index-key -- A story only grows, and two steps may share a moment.
          key={story.length - index}
          title={say(one)}
        >
          <span className="tabular-nums">{showWhen(one.at)}</span>
        </PictureRow>
      ))}
    </ListGroup>
  );
}
