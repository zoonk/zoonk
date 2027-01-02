"use client";

import { useTaskFootHeight } from "@zoonk/learn/_components/task-foot-height";
import {
  TASK_ASIDE_HEADER_CLASS,
  TASK_ASIDE_PLACE_CLASS,
  TASK_GUTTER_CLASS,
  TaskAsideContent,
} from "@zoonk/learn/_components/task-layout";
import { focusOnPointer } from "@zoonk/learn/questions/answer-field";
import { BOTTOM_BAR_ROOM_CLASS } from "@zoonk/ui/components/bottom-bar";
import { BusyIcon, Button, buttonVariants } from "@zoonk/ui/components/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@zoonk/ui/components/tooltip";
import { cn } from "@zoonk/ui/lib/utils";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { ChevronLeftIcon, ChevronRightIcon, MessageCircleQuestionMarkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useId, useRef } from "react";
import { getLessonFocusTarget } from "../lesson/_utils/lesson-focus";
import { QuestionComposer } from "./lesson-question-composer";
import { isAboutCheckedAnswer } from "./lesson-question-context";
import { LessonQuestionNavigationContext } from "./lesson-question-navigation";
import { useLessonQuestionController } from "./lesson-question-provider";
import { type OfferedSuggestion } from "./lesson-question-state";
import { QuestionThread, TutorWelcome } from "./lesson-question-thread";
import { type TutorBuddy, useTutorBuddy } from "./tutor-buddy-context";
import { TutorSuggestions, useOffersSuggestions } from "./tutor-suggestions";
import { type LessonQuestionController } from "./use-lesson-questions";
import { useTutorSuggestions } from "./use-tutor-suggestions";
import { useTutorWords } from "./use-tutor-words";

function useComposerLabel({ context, identity }: TutorBuddy): string {
  const words = useTutorWords(identity);

  if (isAboutCheckedAnswer(context)) {
    return words.askAboutAnswer;
  }

  return context.kind === "item" ? words.askAboutQuestion : words.askAboutScreen;
}

function DockComposer({ buddy }: { buddy: TutorBuddy }) {
  const { ask } = useTutorWords(buddy.identity);
  const controller = useLessonQuestionController();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const label = useComposerLabel(buddy);
  const { docked } = buddy;
  const { state } = controller;

  useEffect(() => {
    if (docked) {
      focusOnPointer(inputRef.current);
    }
  }, [docked]);

  const dockController: LessonQuestionController = {
    ...controller,
    send: () => {
      const question = state.draft.trim();

      buddy.ask({
        question,
        suggestion:
          question === state.suggestion?.question ? state.suggestion.suggestion : undefined,
      });

      return Promise.resolve();
    },
  };

  return (
    <QuestionComposer
      controller={dockController}
      inputRef={inputRef}
      label={label}
      placeholder={ask}
    />
  );
}

function DockSignUp({ buddy }: { buddy: TutorBuddy }) {
  const t = useExtracted();
  const { loginHref } = buddy.navigation;

  return (
    <div className="flex flex-col gap-2">
      {!buddy.docked && (
        <p className="text-muted-foreground text-sm">{t("Questions need a free account")}</p>
      )}
      <DocumentLink
        // A lesson's end may offer the account itself, in its bar.
        className={cn(
          buttonVariants({ size: "lg", variant: "outline" }),
          "w-full group-has-data-sign-up/task:hidden",
        )}
        href={loginHref}
      >
        {t("Create a free account")}
      </DocumentLink>
    </div>
  );
}

function useDockSuggestions(buddy: TutorBuddy): OfferedSuggestion[] {
  const controller = useLessonQuestionController();

  return useTutorSuggestions({
    context: buddy.context,
    lessonSuggestions: controller.suggestions,
    prompts: controller.prompts,
    suggestionsOnly: controller.suggestionsOnly,
  });
}

function DockedConversation({ buddy }: { buddy: TutorBuddy }) {
  const t = useExtracted();
  const { questions } = useTutorWords(buddy.identity);

  const back = () => {
    buddy.close();
    getLessonFocusTarget()?.focus({ preventScroll: true });
  };

  return (
    <section
      aria-label={questions}
      className={cn(
        "bg-background with-aside:top-(--task-top) with-aside:bottom-(--task-aside-inset) with-aside:z-40 with-aside:flex with-aside:flex-col hidden",
        TASK_ASIDE_PLACE_CLASS,
      )}
      data-aside-cover=""
      data-slot="tutor-docked-conversation"
    >
      <div className={TASK_ASIDE_HEADER_CLASS}>
        <Button
          className="text-muted-foreground"
          edge="start"
          onClick={back}
          size="sm"
          variant="ghost"
        >
          <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
          {buddy.context.kind === "item"
            ? t("Back")
            : t({
                description: "Heading of the panel that recaps the lesson, not a button.",
                message: "From the lesson",
              })}
        </Button>

        <p className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs font-medium">
          <span
            aria-hidden="true"
            className="flex size-5 shrink-0 items-center justify-center *:size-5!"
          >
            {buddy.identity.avatar}
          </span>
          <span className="truncate">{buddy.identity.name}</span>
        </p>
      </div>

      <div className="min-h-0 flex-1">
        <QuestionThread identity={buddy.identity} />
      </div>
    </section>
  );
}

function Dock({ buddy }: { buddy: TutorBuddy }) {
  const { canAskQuestions } = useLessonQuestionController();
  const dockRef = useRef<HTMLDivElement>(null);
  const offersSuggestions = useOffersSuggestions();
  const suggests = buddy.suggests && canAskQuestions && !buddy.docked && offersSuggestions;
  const suggestions = useDockSuggestions(buddy);

  useTaskFootHeight(dockRef);

  return (
    <LessonQuestionNavigationContext value={buddy.navigation}>
      <TaskAsideContent
        className="with-aside:group-data-aside/task:pt-0 not-first:hidden group-has-data-[slot=task-aside-content]/task:hidden"
        data-slot="tutor-intro"
      >
        <TutorWelcome
          identity={buddy.identity}
          onSelect={buddy.ask}
          suggestions={suggests ? suggestions : []}
        />
      </TaskAsideContent>

      {buddy.docked && <DockedConversation buddy={buddy} />}

      <div
        className={cn("flex flex-col lg:bottom-(--task-bottom)", TASK_ASIDE_PLACE_CLASS)}
        data-slot="tutor-dock"
        ref={dockRef}
      >
        {suggests && (
          <TutorSuggestions
            className="bg-background px-frame max-h-[25dvh] overflow-y-auto py-2 group-not-has-data-[slot=task-aside-content]/task:[[data-slot=tutor-intro]:first-child~*_&]:hidden"
            onSelect={buddy.ask}
            suggestions={suggestions}
          />
        )}

        <div className={cn("bg-background px-frame", TASK_GUTTER_CLASS, BOTTOM_BAR_ROOM_CLASS)}>
          {canAskQuestions ? <DockComposer buddy={buddy} /> : <DockSignUp buddy={buddy} />}
        </div>
      </div>
    </LessonQuestionNavigationContext>
  );
}

export function TutorDock() {
  const buddy = useTutorBuddy();
  return buddy ? <Dock buddy={buddy} /> : null;
}

function ConversationLink({ buddy, fallback }: { buddy: TutorBuddy; fallback: React.ReactNode }) {
  const t = useExtracted();
  const count = useLessonQuestionController().state.questions.length;

  if (count === 0) {
    return fallback;
  }

  const questions = t({
    description: "[tutor-count] Number of questions the learner has asked the tutor.",
    id: "tutorQuestionCount",
    message: "{count, plural, one {# question} other {# questions}}",
    values: { count },
  });

  return (
    <button
      aria-label={[questions, buddy.identity.name].join(", ")}
      className="text-muted-foreground hover:text-foreground focus-visible:outline-ring/50 hit-area edge relative -me-(--edge-pull) inline-flex items-center gap-0.5 rounded-md px-1 font-sans text-xs font-medium transition-colors outline-none select-none [--edge-text-end:--spacing(1)] [--icon-size:--spacing(3.5)] focus-visible:outline-3 focus-visible:outline-solid"
      onClick={() => buddy.open()}
      type="button"
    >
      <span
        aria-hidden="true"
        className="mr-1.5 flex size-5 shrink-0 items-center justify-center *:size-5!"
      >
        {buddy.identity.avatar}
      </span>
      {questions}
      <BusyIcon>
        <ChevronRightIcon aria-hidden="true" className="size-3.5" />
      </BusyIcon>
    </button>
  );
}

export function TutorConversationLink({ fallback = null }: { fallback?: React.ReactNode }) {
  const buddy = useTutorBuddy();
  return buddy ? <ConversationLink buddy={buddy} fallback={fallback} /> : fallback;
}

/**
 * One size in every state, so a miss never resizes the main action beside it. On a phone it's the
 * icon alone, leaving the row's room to the main action.
 */
export function TutorAskButton(props: Omit<React.ComponentProps<typeof AskButton>, "buddy">) {
  const buddy = useTutorBuddy();
  return buddy && <AskButton buddy={buddy} {...props} />;
}

function AskButton({
  buddy,
  offers = false,
  onOpen,
}: {
  buddy: TutorBuddy;
  /** The learner looks stuck here. Once they've opened the buddy on this screen, they know. */
  offers?: boolean;
  onOpen?: (offered: boolean) => void;
}) {
  const t = useExtracted();
  const descriptionId = useId();
  const words = useTutorWords(buddy.identity);
  const { isHelp, name } = buddy.identity;
  const isOffering = offers && !buddy.consulted;

  const open = () => {
    onOpen?.(isOffering);
    buddy.open();
  };

  return (
    <>
      <Tooltip>
        <TooltipTrigger
          aria-describedby={isHelp ? undefined : descriptionId}
          onClick={open}
          render={
            <Button
              className={cn(
                "question-ask with-aside:hidden h-11 shrink-0 max-lg:w-11 max-lg:px-0",
                isOffering && "bg-selected-tint contrast-more:border-input border-transparent",
              )}
              data-slot="question-ask"
              size="lg"
              type="button"
              variant="outline"
            />
          }
        >
          <MessageCircleQuestionMarkIcon aria-hidden="true" />
          <span className="max-lg:hidden">{isHelp ? words.button : t("Ask")}</span>
          <span className="sr-only lg:hidden">{words.button}</span>
        </TooltipTrigger>
        {!isHelp && (
          <span className="sr-only max-lg:hidden" id={descriptionId}>
            {name}
          </span>
        )}
        <TooltipContent>
          {isOffering ? [words.button, words.another].join(". ") : words.button}
        </TooltipContent>
      </Tooltip>
      <span className="with-aside:hidden sr-only" role="status">
        {isOffering && words.another}
      </span>
    </>
  );
}
