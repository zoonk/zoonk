"use client";

import { PersonCard, PersonColumns, PersonFacts } from "@/components/practice/person-card";
import { GoalsToReach, QuietLine } from "@/components/practice/practice-parts";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { getTogetherPath } from "@/lib/try-paths";
import { type SeenTry } from "@zoonk/core/teams/try/see-tried";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { getFirstName } from "@zoonk/utils/first-name";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { answerThemAction } from "./try-actions";

type Practice = Extract<SeenTry, { kind: "practice" }>;

/** Nothing starts before the press. With somebody beside them it costs nothing, so there's always that to try. */
export function TriedPractice({
  need,
  page: { goals, opening, person, starts, story },
  readyId,
}: Pick<Practice, "page" | "readyId"> & { need: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const answer = usePracticeAction();
  const [isUsedUp, setIsUsedUp] = useState(false);

  const start = () => {
    answer.run(async () => {
      const started = await answerThemAction({ locale, need, readyId });

      if (started && "isFailed" in started && started.reason === "tooMany") {
        setIsUsedUp(true);
        return null;
      }

      return started;
    });
  };

  return (
    <PersonColumns>
      <PersonCard isPart person={person} says={opening} starts={starts}>
        {isUsedUp ? (
          <div className="flex w-full flex-col gap-4">
            <p className="text-sm text-balance">{t("No more chats today. More tomorrow.")}</p>
            {/* oxlint-disable-next-line zoonk/main-action-in-bar -- On the card of whoever it's with. */}
            <LearnLink
              className={buttonVariants({ size: "xl" })}
              href={getTogetherPath(readyId, need)}
            >
              {t("With a colleague")}
            </LearnLink>
          </div>
        ) : (
          <Button busy={answer.isBusy} className="w-full" onClick={start} size="xl">
            {t({
              description: "A button. Starts a chat with an invented person, such as Diane.",
              message: "Answer {name}",
              values: { name: getFirstName(person.name) },
            })}
          </Button>
        )}
      </PersonCard>
      <PersonFacts>
        {story && <p className="max-w-prose text-pretty">{story}</p>}
        <GoalsToReach goals={goals} />
        <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
          {t("Only you see this. {name} is an AI.", { name: getFirstName(person.name) })}
        </QuietLine>
      </PersonFacts>
    </PersonColumns>
  );
}
