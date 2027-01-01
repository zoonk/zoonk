"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { sayNoAnswerAction, sayWhatTheySaidAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence, type seeAbsences } from "@zoonk/core/schools/absences/list-absences";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { Doors } from "../look/doors";
import { findNextPhone } from "./next-phone";
import { SomethingElse } from "./something-else";
import { useCaseReasons } from "./use-case-reasons";

type Said = "later" | "sick" | "unknown";

/** What the family said, by one press. Only one of them raises an alarm, and it's the one in amber. */
export function Answers({
  absence,
  isPast,
  onClosed,
  onMissed,
  seen,
}: {
  absence: WaitingAbsence;
  /** Its day is over, so it's only about why. */
  isPast: boolean;
  onClosed: () => void;
  /** The family said something since the page was read, from this step on. */
  onMissed: (step: number) => void;
  seen: Pick<z.output<typeof seeAbsences.output>, "mayOpenFiles" | "timeZone" | "today">;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { absenceId, calls, firstName, personId, phones, state, steps } = absence;
  const onNews = () => onMissed(steps);

  const { change, pending } = useChange(useCaseReasons(), {
    onRefused: {
      isAlarm: () => {
        onNews();
        router.refresh();
      },
      news: onNews,
    },
  });

  const [writing, setWriting] = useState<{
    adultId: string | null;
    from: number;
    title: string;
  } | null>(null);

  const isAlarm = state === "alarm";
  const own = calls.find(({ isYou }) => isYou);
  const mine = phones.find(({ adultId }) => adultId === own?.adultId);
  // Somebody with a desk phone dials without pressing the number, and it was the one the page said.
  const asked = mine ?? findNextPhone(absence);

  const say = (said: Said, isOver: boolean) => ({
    onClick: () => {
      if (!pending) {
        change(
          () =>
            sayWhatTheySaidAction({
              absenceId,
              adultId: mine?.adultId ?? null,
              personId,
              said,
              seen: steps,
            }),
          { onDone: isOver ? onClosed : undefined },
        );
      }
    },
  });

  const question = mine
    ? t({
        description: "Over the answers to press after a call to one of a child's adults.",
        message: "What did {name} say?",
        values: { name: mine.name },
      })
    : t({
        description: "Over the answers to press after a call to a child's family.",
        message: "What did they say?",
      });

  const why = t({
    description: "Somebody found out why a child missed a day of school.",
    message: "Why was {name} away?",
    values: { name: firstName },
  });

  const title = isPast && !mine ? why : question;

  const sheet = writing && (
    <SomethingElse
      absence={absence}
      onClose={() => setWriting(null)}
      onClosed={onClosed}
      seen={seen}
      {...writing}
    />
  );

  // In an alarm a call either rings out or adds nothing. Where the child is has a button of its own.
  if (isAlarm && !mine) {
    return sheet;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <Doors aria-busy={pending} data-slot="answers">
        {asked && (
          <PictureCard
            chevron={false}
            open={{
              onClick: () => {
                if (!pending) {
                  change(() => sayNoAnswerAction({ absenceId, adultId: asked.adultId, personId }));
                }
              },
            }}
            picture={getKindPicture("call")}
            title={t({ description: "A phone call nobody picked up.", message: "No answer" })}
          />
        )}
        {!isAlarm && (
          <PictureCard
            chevron={false}
            open={say("sick", true)}
            picture={getKindPicture("sick")}
            title={t({ description: "Why a child won't be at school.", message: "Sick" })}
          />
        )}
        {!isAlarm && !isPast && (
          <PictureCard
            chevron={false}
            open={say("later", true)}
            picture={getKindPicture("onTheWay")}
            title={t({ description: "A child is coming to school now.", message: "On the way" })}
          />
        )}
        {(isAlarm || !isPast) && (
          <PictureCard
            chevron={false}
            ground="attention"
            open={say("unknown", false)}
            picture={getKindPicture("unknown")}
            title={t({
              description: "A family doesn't know where their child is. It raises an alarm.",
              message: "They don’t know",
            })}
          />
        )}
      </Doors>
      {!isAlarm && (
        <ListGroup>
          <PictureRow
            open={{
              onClick: () => setWriting({ adultId: mine?.adultId ?? null, from: steps, title }),
            }}
            picture={getKindPicture("somethingElse")}
            title={t({
              description: "None of the answers above. Opens a field.",
              message: "Something else",
            })}
          />
        </ListGroup>
      )}
      {sheet}
    </PageSection>
  );
}
