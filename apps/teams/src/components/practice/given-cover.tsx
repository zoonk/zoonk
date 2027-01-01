"use client";

import { useDayWords } from "@/components/given/day";
import { PracticeFace } from "@/components/look/practice-face";
import { toFacePerson } from "@/components/look/to-face-person";
import { getPracticePath } from "@/lib/learn-paths";
import { type listMyPractices } from "@zoonk/core/practice/list-practices";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { coverSize } from "@zoonk/learn/_components/cover-size";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useSaid } from "./practice-words";

type Given = z.output<typeof listMyPractices.output>["given"][number];

const FACE = coverSize({ phone: 6.5, wide: 11 });
const GIVER = 24;

function useFromWords({ dueOn, givenBy }: Pick<Given, "dueOn" | "givenBy">, today: Date) {
  const t = useExtracted();
  const dayOf = useDayWords(today);
  const name = givenBy && getFirstName(givenBy.name);
  const day = dueOn && dayOf(dueOn, "sentence");

  if (name && day) {
    return t({
      description:
        "Under what somebody to practice with says: who gave it, and the day it's for. {name} is a colleague and {day} a day such as “Friday” or “January 7”.",
      message: "From {name}, by {day}",
      values: { day, name },
    });
  }

  if (name) {
    return t({
      description:
        "[sent-by] Under what somebody to practice with says: the colleague who gave it, such as Leo.",
      message: "From {name}",
      values: { name },
    });
  }

  return day
    ? t({
        description:
          "The day something is for, over its title. {day} is a weekday, such as Friday, or a date, such as January 15.",
        message: "By {day}",
        values: { day },
      })
    : null;
}

/** The first practice somebody was given: who waits for an answer, large, and the way in. */
export function GivenCover({
  company,
  given: { dueOn, givenBy, person, says, situationId, starts, workId },
  today,
}: {
  company: string;
  given: Given;
  today: Date;
}) {
  const t = useExtracted();
  const said = useSaid();
  const from = useFromWords({ dueOn, givenBy }, today);

  return (
    <CoverShelf>
      <CoverFrame
        line={
          from && (
            <span className="flex items-center gap-2">
              {givenBy && <PersonFace isNamed person={toFacePerson(givenBy)} size={GIVER} />}
              {from}
            </span>
          )
        }
        subject={{
          drawing: <PracticeFace mood={starts} person={person} size={FACE} />,
          ground: "conversation",
          kind: "drawing",
        }}
        title={said(says)}
      >
        <EnterLink href={getPracticePath({ company, situationId, workId })} size="lg">
          {t({
            description: "A button. Starts a chat with an invented person, such as Diane.",
            message: "Answer {name}",
            values: { name: getFirstName(person.name) },
          })}
        </EnterLink>
      </CoverFrame>
    </CoverShelf>
  );
}
