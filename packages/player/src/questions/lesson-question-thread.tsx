"use client";

import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { MessageScrollerContent, MessageScrollerItem } from "@zoonk/ui/components/message-scroller";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { MessageSquareTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense, useState } from "react";
import { type LessonQuestionApiError } from "./lesson-question-api";
import { QuestionErrorAction, RequestErrorMessage } from "./lesson-question-errors";
import { useLessonQuestionNavigation } from "./lesson-question-navigation";
import { useLessonQuestionController } from "./lesson-question-provider";
import { type OfferedSuggestion } from "./lesson-question-state";
import { isLessonQuestionAnswerInProgress } from "./lesson-question-status";
import {
  ThreadPanel,
  ThreadViewport,
  ThreadViewportSkeleton,
} from "./lesson-question-thread-viewport";
import { useModuleSubject } from "./module-subject";
import { TutorSuggestions, useOffersSuggestions } from "./tutor-suggestions";
import { type LessonQuestionController } from "./use-lesson-questions";
import { useTutorSuggestions } from "./use-tutor-suggestions";
import { WaitForFirstShow } from "./wait-for-first-show";

function ThreadLoadError({
  error,
  onRetry,
}: {
  error: LessonQuestionApiError | null;
  onRetry: () => void;
}) {
  return (
    <Empty className="min-h-full">
      <EmptyHeader>
        <EmptyMedia className="in-data-[slot=lesson-question-drawer]:hidden" variant="icon">
          <MessageSquareTextIcon />
        </EmptyMedia>
        <EmptyDescription>
          <RequestErrorMessage error={error} />
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <QuestionErrorAction error={error} onRetry={onRetry} />
      </EmptyContent>
    </Empty>
  );
}

function useThreadLabel({
  callLabel,
  contextKind,
}: {
  callLabel?: string;
  contextKind: LessonQuestionController["state"]["context"]["kind"];
}) {
  const t = useExtracted();
  const isModule = useModuleSubject();

  switch (contextKind) {
    case "call":
      return callLabel;
    case "chapter":
      return t("Questions about this chapter");
    case "mock":
      return t("Questions about this mock exam");
    case "plan":
      return t("Questions about your plan");
    case "subject":
      return isModule ? t("Questions about this module") : t("Questions about this subject");
    case "item":
      return t("Questions about this question");
    case "answer":
    case "lesson":
    case "step":
      return t("Questions about this lesson");
    default:
      return contextKind satisfies never;
  }
}

function TutorIntro({ guest = false, identity }: { guest?: boolean; identity: TutorIdentity }) {
  const t = useExtracted();

  return (
    <EmptyHeader>
      <EmptyMedia
        aria-hidden="true"
        className={guest ? undefined : "in-data-[slot=lesson-question-drawer]:hidden"}
      >
        {identity.figure}
      </EmptyMedia>
      {guest && (
        <>
          <EmptyTitle className="in-data-[slot=lesson-question-drawer]:hidden">
            {t("Ask {name}", { name: identity.name })}
          </EmptyTitle>
          <EmptyDescription>
            {t("With a free account, you can ask about anything in a lesson.")}
          </EmptyDescription>
        </>
      )}
      <EmptyDescription>
        {t("{name} is an AI study buddy and can make mistakes.", { name: identity.name })}
      </EmptyDescription>
    </EmptyHeader>
  );
}

/** The buddy's empty state wherever its chat opens: who it is, then what to ask. */
export function TutorWelcome({
  identity,
  onSelect,
  suggestions,
  ...props
}: Omit<React.ComponentProps<typeof Empty>, "onSelect"> & {
  identity: TutorIdentity;
  onSelect: (suggestion: OfferedSuggestion) => void;
  suggestions: readonly OfferedSuggestion[];
}) {
  return (
    <Empty {...props}>
      <TutorIntro identity={identity} />
      <EmptyContent>
        <TutorSuggestions onSelect={onSelect} suggestions={suggestions} />
      </EmptyContent>
    </Empty>
  );
}

function EmptyThread({
  prompts,
  context,
  identity,
  lessonSuggestions,
  onSelect,
  suggestionsOnly,
}: {
  prompts: LessonQuestionController["prompts"];
  context: LessonQuestionController["state"]["context"];
  identity: TutorIdentity;
  lessonSuggestions: readonly LessonTutorSuggestion[] | null;
  onSelect: (suggestion: OfferedSuggestion) => void;
  suggestionsOnly: boolean;
}) {
  const { call } = useLessonQuestionNavigation();

  const offered = useTutorSuggestions({
    context,
    lessonSuggestions: lessonSuggestions ?? [],
    prompts,
    suggestionsOnly,
  });

  const suggestions = lessonSuggestions ? (call?.suggestions ?? offered) : [];

  return (
    <TutorWelcome
      className="min-h-full"
      identity={identity}
      onSelect={onSelect}
      suggestions={suggestions}
    />
  );
}

/**
 * A sent question keeps its sending turn's element once it's saved, so the scroller sees one turn
 * and moves to it once, when it's sent.
 */
function useTurnKeys(state: LessonQuestionController["state"]) {
  const lastId = state.questions.at(-1)?.id ?? null;
  const sending = state.creating !== null;

  const [keys, setKeys] = useState({
    before: lastId,
    saved: new Map<string, string>(),
    sending,
    sends: 0,
  });

  if (sending !== keys.sending) {
    const saved = !sending && lastId !== null && lastId !== keys.before;

    setKeys({
      before: lastId,
      saved: saved ? new Map(keys.saved).set(lastId, `sent-${keys.sends}`) : keys.saved,
      sending,
      sends: sending ? keys.sends + 1 : keys.sends,
    });
  }

  return {
    of: (questionId: string) => keys.saved.get(questionId) ?? questionId,
    sending: `sent-${keys.sends}`,
  };
}

type QuestionThreadProps = { identity: TutorIdentity; quote?: React.ReactNode };

const turns = createOnDemand(() => import("./lesson-question-turn"));

function ThreadTurns({ identity, quote }: QuestionThreadProps) {
  const { EarlierTurns, QuestionTurn, SENDING_TURN_ID, SendingTurn } = turns.useRequiredModule();
  const { call, renderPlanChange, renderToolOffer } = useLessonQuestionNavigation();
  const { answerPlanChange, state } = useLessonQuestionController();

  const threadLabel = useThreadLabel({
    callLabel: call?.threadLabel,
    contextKind: state.context.kind,
  });

  const keys = useTurnKeys(state);

  return (
    <ThreadViewport
      aria-busy={state.questions.some(isLessonQuestionAnswerInProgress)}
      aria-label={threadLabel}
      role="log"
    >
      {quote}
      {/* Outside the turns, so the scroller sees earlier questions arrive before the first one and keeps the reader's place. */}
      {state.hasMore && (
        <div className="pb-8">
          <EarlierTurns />
        </div>
      )}
      <MessageScrollerContent role="presentation">
        {[
          ...state.questions.map((question, index) => (
            <MessageScrollerItem
              className="[content-visibility:visible]"
              key={keys.of(question.id)}
              messageId={question.id}
              scrollAnchor={index === state.questions.length - 1}
            >
              <QuestionTurn
                identity={identity}
                planChange={
                  question.planChange &&
                  renderPlanChange?.({ change: question.planChange, onAnswered: answerPlanChange })
                }
                previous={state.questions[index - 1] ?? null}
                question={question}
                toolOffer={question.toolOffer && renderToolOffer?.(question.toolOffer)}
              />
            </MessageScrollerItem>
          )),
          state.creating && (
            <MessageScrollerItem
              className="[content-visibility:visible]"
              key={keys.sending}
              messageId={SENDING_TURN_ID}
              scrollAnchor
            >
              <SendingTurn identity={identity} question={state.creating.question} />
            </MessageScrollerItem>
          ),
        ]}
      </MessageScrollerContent>
    </ThreadViewport>
  );
}

export function QuestionThread({ identity, quote }: QuestionThreadProps) {
  const controller = useLessonQuestionController();
  const { state } = controller;
  const offersSuggestions = useOffersSuggestions();

  if (!controller.canAskQuestions) {
    return (
      <ThreadPanel>
        {quote}
        <Empty className="min-h-full">
          <TutorIntro guest identity={identity} />
        </Empty>
      </ThreadPanel>
    );
  }

  if (state.loadStatus === "loading") {
    return <ThreadViewportSkeleton />;
  }

  if (state.error === "load") {
    return (
      <ThreadPanel>
        {quote}
        <ThreadLoadError error={state.requestError} onRetry={() => void controller.load()} />
      </ThreadPanel>
    );
  }

  if (state.questions.length === 0 && !state.hasMore && !state.creating) {
    return (
      <ThreadPanel>
        {quote}
        <EmptyThread
          prompts={controller.prompts}
          context={state.context}
          identity={identity}
          lessonSuggestions={offersSuggestions ? controller.suggestions : null}
          onSelect={(suggestion) => void controller.sendSuggestion(suggestion)}
          suggestionsOnly={controller.suggestionsOnly}
        />
      </ThreadPanel>
    );
  }

  return (
    <Suspense fallback={<ThreadViewportSkeleton />}>
      <WaitForFirstShow questions={state.questions}>
        <ThreadTurns identity={identity} quote={quote} />
      </WaitForFirstShow>
    </Suspense>
  );
}
