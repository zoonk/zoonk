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
import { type WayTaught, isOurs } from "./no-course";
import { useRecordWords } from "./use-record-words";

/**
 * The one press of a law's page. It puts the law on the company's list and goes on to who gets it, or to who was
 * taught where no course of ours is. First it asks which of the law's schedules is theirs, where it has more than one.
 */
export function AddLawBar({
  cardId,
  company,
  insteadOf,
  isMain,
  place,
  schedules,
  taught,
}: {
  cardId: string;
  company: string;
  /** The draft they came from. */
  insteadOf?: string;
  /** Not while something above it waits for an answer. */
  isMain: boolean;
  /** Where it's for, when that isn't where the company is. */
  place: string | null;
  /** None where the law has the same dates for everybody. */
  schedules?: readonly Schedule[];
  taught: WayTaught;
}) {
  const t = useExtracted();
  const router = useRouter();
  const recordWords = useRecordWords();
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
        onReady: ({ id }) => {
          setIsAsking(false);

          if (isOurs(taught)) {
            carryGiving(id);
          }

          router.push(getRequirementPath(company, id, isOurs(taught) ? "" : "/taught"));
        },
      },
    );

  const press = () => (schedules ? setIsAsking(true) : add(null));

  const words = isOurs(taught)
    ? t({
        description: "A button. Opens who gets a course, a conversation to practice or a language.",
        message: "Give it to…",
      })
    : recordWords({ isInPerson: taught === "inPerson" });

  return (
    <BottomBar>
      <BottomBarActions>
        {isMain ? (
          <EnterButton busy={pending} onClick={press}>
            {words}
          </EnterButton>
        ) : (
          <Button busy={pending} onClick={press} variant="outline">
            {words}
          </Button>
        )}
        {isAsking && schedules && (
          <ScheduleSheet
            busy={pending}
            onClose={() => setIsAsking(false)}
            onPick={add}
            schedules={schedules}
          />
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
