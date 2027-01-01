"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import {
  sayNoAnswerAction,
  sayWhatTheySaidAction,
  sayWhereTheyAreAction,
} from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Doors } from "../look/doors";
import { findNextPhone } from "./next-phone";
import { OwnWords } from "./say-where";

export function useCaseReasons() {
  const t = useExtracted();

  return {
    isAlarm: t({
      description:
        "Somebody pressed that a child is sick or on the way, and meanwhile the family said they don't know where the child is.",
      message: "Nobody knows where they are now. Look again.",
    }),
    notFound: t("Somebody already closed this one"),
    wrongDays: t("That day is over."),
  };
}

type Said = "later" | "sick" | "unknown";

/** What the family said, by one press. Only one of them raises an alarm, and it's the one in amber. */
export function Answers({
  absence,
  isPast,
  onClosed,
}: {
  absence: WaitingAbsence;
  /** Its day is over, so it's only about why. */
  isPast: boolean;
  onClosed: () => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useCaseReasons());
  const [isWriting, setIsWriting] = useState(false);
  const { absenceId, calling, firstName, personId, phones, state } = absence;
  const isAlarm = state === "alarm";

  const mine = calling?.isYou
    ? phones.find(({ adultId }) => adultId === calling.adultId)
    : undefined;
  // Somebody with a desk phone dials without pressing the number, and it was the one the page said.
  const asked = mine ?? findNextPhone(absence);

  const say = (said: Said, isOver: boolean) => ({
    onClick: () => {
      if (!pending) {
        change(
          () =>
            sayWhatTheySaidAction({ absenceId, adultId: mine?.adultId ?? null, personId, said }),
          { onDone: isOver ? onClosed : undefined },
        );
      }
    },
  });

  const title = mine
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

  // In an alarm a call either rings out or adds nothing. Where the child is has a button of its own.
  if (isAlarm && !mine) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{isPast && !mine ? why : title}</PageSectionTitle>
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
        {!isPast && (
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
            open={{ onClick: () => setIsWriting(true) }}
            picture={getKindPicture("somethingElse")}
            title={t({
              description: "None of the answers above. Opens a field.",
              message: "Something else",
            })}
          />
        </ListGroup>
      )}
      {isWriting && (
        <OwnWords
          busy={pending}
          onClose={() => setIsWriting(false)}
          onSay={(words) =>
            change(
              () => sayWhereTheyAreAction({ absenceId, adultId: mine?.adultId, personId, words }),
              { onDone: onClosed },
            )
          }
          title={isPast ? why : title}
        />
      )}
    </PageSection>
  );
}
