"use client";

import { usePlanSheet } from "@/components/billing/plan-sheet-context";
import { useLanguageInSentence } from "@/components/given/given-title";
import { startLanguageAction, tickWorkAction } from "@/components/today/today-actions";
import { useChange } from "@/components/use-change";
import { sayStillRightAction } from "@/lib/actions/keep-right-actions";
import { answerForNewPersonAction } from "@/lib/actions/path-actions";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useSettle } from "./queue-context";

/** Does it, then the cover says so until somebody presses Next. */
function SettleButton<Data>({
  act,
  children,
  settled,
}: {
  act: () => Promise<TeamsAnswer<Data>>;
  children: React.ReactNode;
  settled: string;
}) {
  const settle = useSettle();
  const { change, pending } = useChange();

  return (
    <EnterButton
      busy={pending}
      onClick={() => change(act, { onReady: () => settle(settled) })}
      size="lg"
    >
      {children}
    </EnterButton>
  );
}

/** `isNews`: they read what changed, so nothing was done. */
export function TickButton({
  company,
  isNews = false,
  settled,
  workId,
}: {
  company: string;
  isNews?: boolean;
  settled: string;
  workId: string;
}) {
  const t = useExtracted();

  return (
    <SettleButton act={() => tickWorkAction({ company, workId })} settled={settled}>
      {isNews
        ? t({ description: "A button. They read what changed in a course.", message: "Got it" })
        : t({
            description: "A button. Says they did something on their list.",
            message: "I did it",
          })}
    </SettleButton>
  );
}

/** Something somebody does for a new person: a coffee, or a yes to whether they're ready. */
export function NewPersonButtons({
  asks,
  company,
  settled,
  workId,
}: {
  /** It's a question. "Not yet" asks again in a week and is kept nowhere. */
  asks: boolean;
  company: string;
  settled: string;
  workId: string;
}) {
  const t = useExtracted();
  const settle = useSettle();
  const no = useChange();
  const yes = useChange();

  return (
    <>
      {asks && (
        <Button
          busy={no.pending}
          disabled={yes.pending}
          onClick={() =>
            no.change(() => answerForNewPersonAction(company, { answer: "notYet", workId }), {
              onReady: () =>
                settle(
                  t({
                    description:
                      "After somebody said a new person isn't ready for something yet. The question comes back.",
                    message: "We’ll ask again in a week",
                  }),
                ),
            })
          }
          size="lg"
          variant="outline"
        >
          {t({
            description:
              "[goal-status] A button. Answers whether a new person is ready for something. It's asked again a week later.",
            id: "notYet",
            message: "Not yet",
          })}
        </Button>
      )}
      <EnterButton
        busy={yes.pending}
        disabled={no.pending}
        onClick={() =>
          yes.change(() => answerForNewPersonAction(company, { answer: "yes", workId }), {
            onReady: () => settle(settled),
          })
        }
        size="lg"
      >
        {asks
          ? t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })
          : t({
              description: "A button. Says they did something on their list.",
              message: "I did it",
            })}
      </EnterButton>
    </>
  );
}

export function StillRightButton({
  company,
  settled,
  trainingId,
}: {
  company: string;
  settled: string;
  trainingId: string;
}) {
  const t = useExtracted();

  return (
    <SettleButton
      act={() => sayStillRightAction({ company, input: { trainingId } })}
      settled={settled}
    >
      {t({ description: "A button. What a course teaches is still true.", message: "Still right" })}
    </SettleButton>
  );
}

/** For whoever is in as soon as the company has a plan. */
export function PlanButton() {
  const t = useExtracted();
  const openPlan = usePlanSheet();
  const [isOpening, setIsOpening] = useState(false);

  const press = async () => {
    setIsOpening(true);
    await openPlan();
    setIsOpening(false);
  };

  return (
    <EnterButton busy={isOpening} onClick={() => void press()} size="lg">
      {t({
        description: "[button] A button. Opens what a plan costs, to start it.",
        message: "See the plan",
      })}
    </EnterButton>
  );
}

/** It leaves for their own Zoonk, where a language is learned. */
export function LanguageButton({
  company,
  language,
  workId,
}: {
  company: string;
  language: string;
  workId: string;
}) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const { change, pending } = useChange();

  const goal = t({
    description:
      "What somebody's private Zoonk opens with, after “I want to”. {language} is a language's name.",
    message: "learn {language}",
    values: { language: nameOf(language) },
  });

  return (
    <EnterButton
      busy={pending}
      onClick={() => change(() => startLanguageAction({ company, goal, workId }))}
      size="lg"
    >
      {t({
        description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
        message: "Start",
      })}
    </EnterButton>
  );
}
