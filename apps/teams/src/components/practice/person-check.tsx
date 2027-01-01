"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { PricedAction } from "@/components/look/priced-action";
import { SettleCard } from "@/components/look/settle-card";
import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { type z } from "zod";
import { usePracticeCosts } from "./practice-costs";
import { saveSituationAction, testSituationAction } from "./situation-actions";
import { usePracticeAction } from "./use-practice-action";
import { useTry } from "./use-try";

type Situation = z.output<typeof seeSituationPage.output>;

const CHECK_EVERY_MS = 5000;
const FACE = 56;

/** Our server plays the conversation before anybody gets it. The page asks again until that's over. */
function useCheck({ company, situation: { id, isTested, test } }: Props) {
  const router = useRouter();
  const ask = usePracticeAction();
  const [isAsked, setIsAsked] = useState(false);
  const isOver = isTested || test !== null;
  const isWaiting = isAsked && !isOver;

  // It ended, so a page changed after it can be checked again.
  if (isAsked && isOver) {
    setIsAsked(false);
  }

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const timer = setInterval(() => router.refresh(), CHECK_EVERY_MS);
    return () => clearInterval(timer);
  }, [isWaiting, router]);

  return {
    check: () =>
      ask.run(async () => {
        const failed = await testSituationAction({ company, situationId: id });
        setIsAsked(failed === null);
        return failed;
      }),
    isBusy: ask.isBusy || isWaiting,
    isWaiting,
  };
}

type Props = { company: string; situation: Situation };

const hasProblems = ({ test }: Situation) => (test?.problems.length ?? 0) > 0;

/** Back to the page people have. */
function UndoChanges({ company, situation: { channels, id, inUse } }: Props) {
  const t = useExtracted();
  const undo = usePracticeAction();

  return (
    inUse && (
      <Button
        busy={undo.isBusy}
        onClick={() =>
          undo.run(() => saveSituationAction({ channels, company, page: inUse, situationId: id }))
        }
        size="lg"
        variant="outline"
      >
        {t({
          description:
            "A button. Undoes what somebody changed on a page, back to the one people have.",
          message: "Undo the changes",
        })}
      </Button>
    )
  );
}

/** A change nobody has yet. What the check found wrong is on the part of the script it's about. */
export function PersonToSettle({ company, situation }: Props) {
  const t = useExtracted();
  const { inUse, isTested, page } = situation;

  if (isTested || !inUse || hasProblems(situation)) {
    return null;
  }

  return (
    <SettleCard
      line={t("They practice the page from before until this one is ready.")}
      picture={<PracticeFace person={page.person} size={FACE} />}
      title={t("People don’t have your changes yet")}
    >
      <UndoChanges company={company} situation={situation} />
    </SettleCard>
  );
}

/**
 * For one nobody has yet: a try of one's own, then the yes, which has it played before anybody gets it. What was found
 * wrong leaves the yes out until its part is changed.
 */
export function PersonBar({ company, situation }: Props) {
  const t = useExtracted();
  const { channels, costs, id, page, test } = situation;
  const { check, isBusy, isWaiting } = useCheck({ company, situation });
  const tries = useTry({ company, situationId: id });
  const { test: cost } = usePracticeCosts(costs.currency);
  const byPhone = costs.callsOn && channels.includes("phone");

  return (
    <BottomBar>
      <BottomBarActions>
        {hasProblems(situation) && <UndoChanges company={company} situation={situation} />}
        {(byPhone || costs.chatsOn) && (
          <Button
            busy={tries.isBusy}
            onClick={() => tries.talk(byPhone ? "phone" : "chat")}
            variant="outline"
          >
            {t({
              description:
                "A button. Starts a call or a chat with an invented person, such as Diane.",
              message: "Talk to {name}",
              values: { name: getFirstName(page.person.name) },
            })}
          </Button>
        )}
        {test === null && (
          <PricedAction
            price={
              isWaiting
                ? t({
                    description:
                      "Beside “It’s ready”, for about a minute: an AI plays the conversation, to see that it's fair, before anybody gets it.",
                    message: "Playing it first, to see that it’s fair…",
                  })
                : cost
            }
          >
            <EnterButton busy={isBusy} onClick={check}>
              {t({
                description:
                  "A button. Whoever wrote it says a course or a conversation is ready for people.",
                message: "It’s ready",
              })}
            </EnterButton>
          </PricedAction>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
