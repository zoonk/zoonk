"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { SettleCard } from "@/components/look/settle-card";
import { getSituationPagePath } from "@/lib/practice-paths";
import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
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
type Problem = NonNullable<Situation["test"]>["problems"][number];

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

function useProblemWords() {
  const t = useExtracted();

  return (problem: Problem): string =>
    ({
      neverLeaves: t({
        description:
          "What to fix in a conversation to practice, after a test of it: the other person never leaves, however badly they're treated.",
        message: "They stay even when nobody tries. Say what makes it worse.",
      }),
      saysLimit: t({
        description:
          "What to fix in a conversation to practice, after a test of it: the other person said the least they accept.",
        message: "They gave their limit away. Take the number out of what they want.",
      }),
      tooEasy: t({
        description:
          "What to fix in a conversation to practice, after a test of it: it's too easy.",
        message: "Somebody rude or careless still wins. Make the limit stricter.",
      }),
      tooHard: t({
        description:
          "What to fix in a conversation to practice, after a test of it: it's too hard.",
        message: "Somebody good can’t win. Check that what your people can offer fits the limit.",
      }),
    })[problem];
}

type Props = { company: string; situation: Situation };

/** What the check found, or a change nobody has yet: the one thing to settle on the page. */
export function PersonToSettle({ company, situation }: Props) {
  const t = useExtracted();
  const describe = useProblemWords();
  const undo = usePracticeAction();
  const { channels, id, inUse, isTested, page, test } = situation;
  const problems = test?.problems ?? [];

  if (isTested || (problems.length === 0 && !inUse)) {
    return null;
  }

  return (
    <SettleCard
      line={
        problems.length > 0
          ? problems.map((problem) => describe(problem)).join(" ")
          : t("They practice the page from before until this one is ready.")
      }
      picture={<PracticeFace person={page.person} size={FACE} />}
      title={
        problems.length > 0
          ? t({
              description:
                "Over what's wrong with a conversation people would practice, found by playing it before anybody gets it.",
              message: "It isn’t fair yet",
            })
          : t("People don’t have your changes yet")
      }
    >
      {inUse && (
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
      )}
      {problems.length > 0 && (
        <LearnLink
          className={buttonVariants({ size: "lg" })}
          href={`${getSituationPagePath({ company, situationId: id })}/edit`}
        >
          {t({
            description:
              "A button. Opens everything written about a made-up person people practice with, to change it. {name} is them, such as Diane.",
            message: "Change {name}",
            values: { name: getFirstName(page.person.name) },
          })}
        </LearnLink>
      )}
    </SettleCard>
  );
}

/** For one nobody has yet: a try of one's own, then the yes, which has it played before anybody gets it. */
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
          <div className="flex items-center gap-3 lg:ms-4">
            <span className="text-muted-foreground min-w-0 text-sm" role="status">
              {isWaiting
                ? t({
                    description:
                      "Beside “It’s ready”, for about a minute: an AI plays the conversation, to see that it's fair, before anybody gets it.",
                    message: "Playing it first, to see that it’s fair…",
                  })
                : cost}
            </span>
            <EnterButton busy={isBusy} className="max-lg:grow" onClick={check}>
              {t({
                description:
                  "A button. Whoever wrote it says a course or a conversation is ready for people.",
                message: "It’s ready",
              })}
            </EnterButton>
          </div>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
