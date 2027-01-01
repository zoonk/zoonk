"use client";

import { useChange } from "@/components/use-change";
import { addLawAction } from "@/lib/actions/required-actions";
import { getRequirementPath } from "@/lib/required-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { carryGiving } from "./carried-giving";
import { type Schedule, ScheduleSheet } from "./law-schedule";

type Adding = {
  cardId: string;
  company: string;
  /** The draft they came from. */
  insteadOf?: string;
  /** Where it's for, when that isn't where the company is. */
  place: string | null;
  /** None where the law has the same dates for everybody. */
  schedules?: readonly Schedule[];
};

/** Asks which of the law's schedules is theirs where it has more than one, and adds it with no question otherwise. */
function useAddLaw({
  cardId,
  company,
  insteadOf,
  onAdded,
  place,
  schedules,
}: Adding & { onAdded?: (law: { id: string }) => void }) {
  const { change, pending } = useChange();
  const [isAsking, setIsAsking] = useState(false);

  const add = (schedule: string | null) =>
    change(
      () =>
        addLawAction({
          company,
          input: { cardId, insteadOf, place: place ?? undefined, schedule },
        }),
      {
        onReady: (law) => {
          setIsAsking(false);
          onAdded?.(law);
        },
      },
    );

  return {
    pending,
    press: () => (schedules ? setIsAsking(true) : add(null)),
    sheet: isAsking && schedules && (
      <ScheduleSheet
        busy={pending}
        onClose={() => setIsAsking(false)}
        onPick={add}
        schedules={schedules}
      />
    ),
  };
}

export function AddLawButton({ title, ...adding }: Adding & { title: string }) {
  const t = useExtracted();
  const { pending, press, sheet } = useAddLaw(adding);

  return (
    <>
      <Button
        aria-label={t({
          description:
            "Read aloud: a button that puts a law on the company's list. {title} is the law.",
          message: "Add {title}",
          values: { title },
        })}
        busy={pending}
        className="min-w-14"
        onClick={press}
        size="sm"
        variant="outline"
      >
        {t("Add")}
      </Button>
      {sheet}
    </>
  );
}

/** On a law's own page. One that people take here goes on to who gets it. */
export function AddLawBar({ hasCourse, ...adding }: Adding & { hasCourse: boolean }) {
  const t = useExtracted();
  const router = useRouter();

  const { pending, press, sheet } = useAddLaw({
    ...adding,
    onAdded: ({ id }) => {
      if (hasCourse) {
        carryGiving(id);
      }

      router.push(getRequirementPath(adding.company, id));
    },
  });

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={pending} onClick={press}>
          {hasCourse
            ? t({
                description:
                  "A button. Opens who gets a course, a conversation to practice or a language.",
                message: "Give it to…",
              })
            : t({
                description:
                  "A button. Adds a training Zoonk has no course on to the company's list, to keep who took it somewhere else.",
                message: "Add it to your list",
              })}
        </EnterButton>
        {sheet}
      </BottomBarActions>
    </BottomBar>
  );
}
