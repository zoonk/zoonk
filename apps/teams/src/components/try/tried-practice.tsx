"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { GoalsToReach, QuietLine } from "@/components/practice/practice-parts";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { getTogetherPath } from "@/lib/try-paths";
import { type SeenTry } from "@zoonk/core/teams/try/see-tried";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { answerThemAction } from "./try-actions";

type Practice = Extract<SeenTry, { kind: "practice" }>;

const BUTTON_CLASS =
  "bg-background text-foreground hover:bg-background/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90 w-full";

/** Nothing starts before the press. With somebody beside them it costs nothing, so there's always that to try. */
export function TriedPractice({
  need,
  page: { goals, opening, person, story },
  readyId,
}: Pick<Practice, "page" | "readyId"> & { need: string }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const answer = usePracticeAction();
  const name = getFirstName(person.name);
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
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      <section className="bg-foreground text-background dark:bg-card dark:text-card-foreground flex flex-col items-center gap-6 rounded-3xl p-6 text-center sm:p-9">
        <PracticeFace person={person} size={112} />
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-semibold tracking-tight text-balance">
            {t({
              description:
                "Over an invented person's first message, which somebody answers to practice. {name} is a first name.",
              message: "{name} just wrote to you",
              values: { name },
            })}
          </h2>
          {story && <p className="text-sm text-balance opacity-70">{story}</p>}
        </div>
        <p className="w-full rounded-2xl bg-current/15 p-4 text-start leading-relaxed">{opening}</p>
        {isUsedUp ? (
          <div className="flex w-full flex-col gap-4">
            <p className="text-sm text-balance">{t("No more chats today. More tomorrow.")}</p>
            {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page. */}
            <LearnLink
              className={cn(buttonVariants({ size: "xl" }), BUTTON_CLASS)}
              href={getTogetherPath(readyId, need)}
            >
              {t("With a colleague")}
            </LearnLink>
          </div>
        ) : (
          // oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page.
          <Button busy={answer.isBusy} className={BUTTON_CLASS} onClick={start} size="xl">
            {t({
              description: "A button. Starts a chat with an invented person, such as Diane.",
              message: "Answer {name}",
              values: { name },
            })}
          </Button>
        )}
      </section>
      <div className="flex flex-col gap-7">
        <GoalsToReach goals={goals} />
        <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>
          {t("Only you see this. {name} is an AI.", { name })}
        </QuietLine>
      </div>
    </div>
  );
}
