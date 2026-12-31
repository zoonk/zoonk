"use client";

import { getTalkPath } from "@/lib/family-paths";
import { askMessage } from "@/lib/message-requests";
import { type FamilyQuestion } from "@zoonk/core/schools/families/list-children";
import { type answerMessage } from "@zoonk/core/schools/messages/answer-message";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

/** More than this and the answers read better on the message's own page. */
const MOST_HERE = 3;
/** Nobody agrees to words they haven't seen: a longer message is answered on its own page. */
const MOST_WORDS_HERE = 240;

/** One thing a school asks, answered where it's read. */
export function QuestionCard({
  question: { answer: answerIt, choices, deliveryId, language, title, words },
}: {
  question: FamilyQuestion;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [isAnswering, startAnswer] = useTransition();

  const answer = (choice: string) => {
    setBusy(choice);

    startAnswer(async () => {
      const { data: said } = await safeAsync(() =>
        askMessage<typeof answerMessage>(
          "answerMessage",
          { deliveryId },
          { choice, words: null },
          crypto.randomUUID(),
        ),
      );

      if (said?.status !== "ready") {
        showErrorToast(t("That didn’t get through. Try again."));
      } else if (said.data.next === "looking") {
        // What the school does now is on the message's own page.
        router.push(getTalkPath(deliveryId));
      } else {
        router.refresh();
      }
    });
  };

  const isAnsweredHere =
    choices.length > 0 && choices.length <= MOST_HERE && words.length <= MOST_WORDS_HERE;

  return (
    <section
      className="ring-border flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset sm:p-6"
      data-slot="question-card"
    >
      <div className="flex flex-col gap-1.5" dir={getTextDirection(language)} lang={language}>
        <h2 className="text-xl font-semibold tracking-tight text-balance wrap-anywhere">{title}</h2>
        {words && (
          <p className={cn("text-base wrap-anywhere", !isAnsweredHere && "line-clamp-4")}>
            {words}
          </p>
        )}
      </div>
      {isAnsweredHere ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" role="group">
          {choices.map(({ key, label }) => (
            <Button
              busy={isAnswering && busy === key}
              className="min-h-12 flex-1"
              disabled={isAnswering && busy !== key}
              key={key}
              lang={language}
              onClick={() => answer(key)}
              size="lg"
              variant="outline"
            >
              {label}
            </Button>
          ))}
        </div>
      ) : (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page.
        <EnterLink className="self-start" href={getTalkPath(deliveryId)} size="lg">
          <span dir={getTextDirection(language)} lang={language}>
            {answerIt}
          </span>
        </EnterLink>
      )}
    </section>
  );
}
