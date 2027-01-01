"use client";

import { sayWhereTheyAreAction } from "@/lib/message-actions";
import { getRollPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { WhereFound, useFoundWords } from "./say-where";
import { useCaseReasons } from "./use-case-reasons";

/** What ends it: where a missing child was found, or that one marked as away is here. */
export function FoundBar({
  absence: { absenceId, classId, day, firstName, personId, state, steps },
  onClosed,
}: {
  absence: WaitingAbsence;
  onClosed: () => void;
}) {
  const t = useExtracted();
  const router = useRouter();
  const found = useFoundWords(firstName);

  const { change, pending } = useChange(useCaseReasons(), {
    onRefused: { isAlarm: () => router.refresh() },
  });

  const [isAsking, setIsAsking] = useState(false);

  const say = (words: string, onDone: () => void) =>
    change(() => sayWhereTheyAreAction({ absenceId, personId, seen: steps, words }), { onDone });

  const sayHere = () =>
    say(
      t({
        description: "Kept as where a child was who a class had marked as away.",
        message: "At school",
      }),
      () => {
        // The class's attendance still says away, and the family's record follows it.
        showSuccessToast(
          t({
            description: "A child marked as away is at school after all.",
            message: "{name} is here",
            values: { name: firstName },
          }),
          classId
            ? {
                label: t("Change attendance"),
                onClick: () => router.push(getRollPath({ classId, day })),
              }
            : undefined,
        );

        onClosed();
      },
    );

  const isAlarm = state === "alarm";

  return (
    <>
      <BottomBar>
        <BottomBarActions>
          <Button
            busy={pending && !isAsking}
            onClick={() => (isAlarm ? setIsAsking(true) : sayHere())}
            size="xl"
            type="button"
            variant="outline"
          >
            {isAlarm
              ? found.action
              : t({
                  description: "[button] A child marked as away is at school after all.",
                  message: "{name}’s here",
                  values: { name: firstName },
                })}
          </Button>
        </BottomBarActions>
      </BottomBar>
      {isAsking && (
        <WhereFound
          busy={pending}
          firstName={firstName}
          onClose={() => setIsAsking(false)}
          onSay={(words) => say(words, onClosed)}
        />
      )}
    </>
  );
}
