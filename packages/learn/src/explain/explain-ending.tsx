"use client";

import { type ExplanationView } from "@zoonk/core/view-models/explain/explanation-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleHelpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterLink } from "../_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { MomentReadouts } from "../_components/moment-readouts";
import { PAGE_SECTION_TITLE_CLASS, PageSectionTitle } from "../_components/page";
import { TaskActionBar, TaskActions, TaskAsideContent, TaskBody } from "../_components/task-layout";
import { type LearnBuddy } from "../buddies/use-buddy-name";
import { MomentHeader, MomentSaving, PendingMainAction } from "../session/moment-header";
import { ResultStory } from "../session/story/result-story";
import { type StoryBeat } from "../session/story/story-beats";
import { useQuickExplanationLabel } from "./quick-explanation-label";

type ExplainResult = {
  answered: number;
  brainPower: number;
  correct: number;
  /** What the explanation earned, one screen each after this one. */
  earned: readonly StoryBeat[];
};

function DoneLink({ href, saving }: { href: string; saving: boolean }) {
  const t = useExtracted();

  if (saving) {
    return (
      <PendingMainAction>
        {t({
          description:
            "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
          message: "Done",
        })}
      </PendingMainAction>
    );
  }

  return (
    <EnterLink href={href}>
      {t({
        description:
          "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
        message: "Done",
      })}
    </EnterLink>
  );
}

function QuestionRow({ href, question }: { href: string; question: string }) {
  const quickExplanation = useQuickExplanationLabel();

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <CircleHelpIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{question}</ListRowTitle>
        <ListRowDescription>{quickExplanation}</ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

function ExplainRecap({
  className,
  recap,
}: {
  className?: string;
  recap: ExplanationView["recap"];
}) {
  const t = useExtracted();

  if (recap.length === 0) {
    return null;
  }

  return (
    <TaskAsideContent
      className={cn("with-aside:top-0 with-aside:group-data-aside/task:pt-0", className)}
    >
      <section aria-labelledby="explain-recap" className="with-aside:gap-0 flex flex-col gap-1">
        <h2
          className={cn(
            PAGE_SECTION_TITLE_CLASS,
            "with-aside:text-label with-aside:flex with-aside:h-13 with-aside:shrink-0 with-aside:items-center with-aside:xl:h-15",
          )}
          id="explain-recap"
        >
          {t("In {count, plural, one {# sentence} other {# sentences}}", { count: recap.length })}
        </h2>
        <ol className="flex flex-col [&>li+li]:border-t">
          {recap.map((sentence, index) => (
            <li className="with-aside:first:pt-0 flex items-baseline gap-3 py-3" key={sentence}>
              <span
                aria-hidden="true"
                className="text-faint w-4 shrink-0 font-mono text-xs tabular-nums"
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 text-sm leading-relaxed">{sentence}</span>
            </li>
          ))}
        </ol>
      </section>
    </TaskAsideContent>
  );
}

export function ExplainEnding({
  buddy,
  deeper,
  doneHref,
  explanation,
  questionHref,
  result,
  saving = false,
}: {
  buddy?: LearnBuddy | null;
  deeper: React.ReactNode;
  doneHref: string;
  explanation: Pick<ExplanationView, "goFurther" | "recap" | "title">;
  questionHref: (question: string) => string;
  result: ExplainResult;
  saving?: boolean;
}) {
  const wayOn = <DoneLink href={doneHref} saving={saving} />;

  return (
    <ResultStory
      buddy={buddy}
      earned={result.earned}
      exitHref={doneHref}
      headless
      openingSound={false}
      wayOn={wayOn}
    >
      {(page) => (
        <ExplainPage
          action={page.next ?? wayOn}
          deeper={deeper}
          explanation={explanation}
          questionHref={questionHref}
          result={result}
          saving={saving}
        />
      )}
    </ResultStory>
  );
}

function ExplainPage({
  action,
  deeper,
  explanation,
  questionHref,
  result,
  saving,
}: {
  action: React.ReactNode;
  deeper: React.ReactNode;
  explanation: Pick<ExplanationView, "goFurther" | "recap" | "title">;
  questionHref: (question: string) => string;
  result: ExplainResult;
  saving: boolean;
}) {
  const t = useExtracted();
  const { questions } = explanation.goFurther;

  return (
    <>
      <TaskBody className="gap-7" data-slot="explain-ending">
        <MomentHeader detail={explanation.title} title={t("Now you know")}>
          {saving ? (
            <MomentSaving />
          ) : (
            <MomentReadouts
              brainPower={result.brainPower}
              score={{ answered: result.answered, correct: result.correct }}
            />
          )}
        </MomentHeader>

        <ExplainRecap className={cn(saving && "without-aside:hidden")} recap={explanation.recap} />

        {!saving && (
          <section aria-labelledby="explain-go-further" className="flex flex-col gap-1">
            <PageSectionTitle id="explain-go-further">{t("Want to go further?")}</PageSectionTitle>

            {deeper}

            {questions.length > 0 && (
              <ListGroup>
                {questions.map((question) => (
                  <QuestionRow href={questionHref(question)} key={question} question={question} />
                ))}
              </ListGroup>
            )}
          </section>
        )}
      </TaskBody>

      <TaskActionBar>
        <TaskActions>{action}</TaskActions>
      </TaskActionBar>
    </>
  );
}
