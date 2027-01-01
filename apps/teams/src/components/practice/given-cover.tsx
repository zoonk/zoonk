"use client";

import { GivenLine } from "@/components/given/given-line";
import { PracticeFace } from "@/components/look/practice-face";
import { getPracticePath } from "@/lib/learn-paths";
import { type listMyPractices } from "@zoonk/core/practice/list-practices";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { coverSize } from "@zoonk/learn/_components/cover-size";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useSaid } from "./practice-words";

type Given = z.output<typeof listMyPractices.output>["given"][number];

const FACE = coverSize({ phone: 6.5, wide: 11 });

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

  return (
    <CoverShelf>
      <CoverFrame
        line={(dueOn ?? givenBy) && <GivenLine dueOn={dueOn} givenBy={givenBy} today={today} />}
        subject={{
          drawing: <PracticeFace mood={starts} person={person} size={FACE} />,
          ground: "conversation",
          kind: "drawing",
        }}
        title={said(says)}
      >
        <EnterLink href={getPracticePath({ company, situationId, workId })} size="lg">
          {t({
            description:
              "[reply-to] A button. Starts a chat with an invented person, such as Diane.",
            message: "Answer {name}",
            values: { name: getFirstName(person.name) },
          })}
        </EnterLink>
      </CoverFrame>
    </CoverShelf>
  );
}
