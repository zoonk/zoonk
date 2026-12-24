"use client";

import { GoalRow } from "@/components/practice/practice-parts";
import { usePracticeAction } from "@/components/practice/use-practice-action";
import { getFirstName } from "@/lib/first-name";
import { type SeenTry } from "@zoonk/core/teams/try/see-tried";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { answerThemAction } from "./try-actions";

type Practice = Extract<SeenTry, { kind: "practice" }>;

/** A customer who's already writing, and what a good answer does. Nothing starts before the press. */
export function TriedPractice({
  page: { goals, opening, person, story },
  readyId,
}: Pick<Practice, "page" | "readyId">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const answer = usePracticeAction();
  const name = getFirstName(person.name);

  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
      <section className="bg-foreground text-background dark:bg-card dark:text-card-foreground flex flex-col items-center gap-6 rounded-3xl p-6 text-center sm:p-9">
        <PersonAvatar
          className="size-20 [&_span]:bg-current/15 [&_span]:text-2xl! [&_span]:text-inherit"
          person={{ name: person.name }}
          size="default"
        />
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
        <Button
          busy={answer.isBusy}
          className="bg-background text-foreground hover:bg-background/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/90 w-full"
          onClick={() => answer.run(() => answerThemAction({ locale, readyId }))}
          size="xl"
        >
          {t({
            description: "[button] Starts a chat with an invented person, such as Diane.",
            message: "Answer {name}",
            values: { name },
          })}
        </Button>
      </section>
      <PageSection>
        <PageSectionTitle>{t("What good looks like")}</PageSectionTitle>
        <ListGroup as="ul">
          {goals.map((goal) => (
            <GoalRow goal={goal} key={goal} />
          ))}
        </ListGroup>
        <p className="text-muted-foreground text-sm">
          {t("Only you see this. {name} is an AI.", { name })}
        </p>
      </PageSection>
    </div>
  );
}
