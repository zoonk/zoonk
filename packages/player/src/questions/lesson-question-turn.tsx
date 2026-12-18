"use client";

import {
  type LessonQuestionContextSummary,
  type LessonQuestionMemoryChange,
} from "@zoonk/core/lesson-questions/contract";
import { TutorActionVariant, type TutorCards } from "@zoonk/learn/conversation/tutor-cards";
import { type TutorIdentity, TutorMessage } from "@zoonk/learn/conversation/tutor-identity";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { Button } from "@zoonk/ui/components/button";
import {
  LearnerBubble,
  Message,
  MessageContent,
  MessageHeader,
} from "@zoonk/ui/components/message";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { QuestionAnswer, Thinking } from "./lesson-question-answer";
import { type LessonQuestionContext, isSameTopic } from "./lesson-question-context";
import { useLessonQuestionNavigation } from "./lesson-question-navigation";
import { useLessonQuestionController } from "./lesson-question-provider";
import { isLessonQuestionAnswerInProgress, showsTutorCards } from "./lesson-question-status";
import { useModuleSubject } from "./module-subject";
import { TutorFigure, TutorTeachingCard } from "./tutor-teaching-card";
import { type LessonQuestionController } from "./use-lesson-questions";

function QuestionContextLabel({
  context,
}: {
  context: LessonQuestionContext | LessonQuestionContextSummary;
}) {
  const t = useExtracted();
  const isModule = useModuleSubject();
  const { call } = useLessonQuestionNavigation();

  switch (context.kind) {
    case "answer":
      return t("About your answer");
    case "call":
      return call?.turnLabel;
    case "chapter":
      return t("About this chapter");
    case "lesson":
      return t("About this lesson");
    case "mock":
      return t("About this mock exam");
    case "plan":
      return t("About your plan");
    case "step":
      return t("About this part");
    case "subject":
      return isModule ? t("About this module") : t("About this subject");
    case "item":
      return context.answered ? t("About your answer") : t("About this question");
    default:
      return context satisfies never;
  }
}

function MemoryUpdate({ changes }: { changes: LessonQuestionMemoryChange[] | undefined }) {
  const { renderMemoryUpdate } = useLessonQuestionNavigation();

  if (!changes || changes.length === 0 || !renderMemoryUpdate) {
    return null;
  }

  return renderMemoryUpdate(changes);
}

export function EarlierTurns({ page = false }: { page?: boolean }) {
  const t = useExtracted();
  const { loadEarlier, state } = useLessonQuestionController();

  if (!state.hasMore) {
    return null;
  }

  return (
    <div className="flex flex-col items-center gap-2">
      {state.earlierLoadFailed && (
        <p className="text-destructive-text text-center text-sm" role="alert">
          {page
            ? t("Couldn’t load earlier messages. Try again.")
            : t("Couldn’t load earlier questions. Try again.")}
        </p>
      )}
      <Button
        busy={state.isLoadingEarlier}
        onClick={() => void loadEarlier()}
        size="sm"
        type="button"
        variant="outline"
      >
        {page ? t("Load earlier messages") : t("Load earlier questions")}
      </Button>
    </div>
  );
}

function Turn({
  about,
  answer,
  children,
  identity,
  newTopic,
  page,
  question,
}: {
  about: LessonQuestionContext | LessonQuestionContextSummary;
  answer: React.ReactNode;
  children?: React.ReactNode;
  identity: TutorIdentity;
  newTopic: boolean;
  page: boolean;
  question: string;
}) {
  const t = useExtracted();

  return (
    <article
      aria-label={t({
        description: "Label of the field where the learner types a question.",
        message: "Your question",
      })}
      className={cn("flex flex-col", page ? "gap-5" : "gap-3")}
    >
      <Message align="end">
        <MessageContent>
          {!page && newTopic && (
            <MessageHeader>
              <QuestionContextLabel context={about} />
            </MessageHeader>
          )}
          <LearnerBubble>{question}</LearnerBubble>
        </MessageContent>
      </Message>

      <TutorMessage identity={identity} page={page}>
        <Bubble variant="ghost">
          <BubbleContent className={cn(page && "text-reading leading-[1.55]")}>
            {answer}
          </BubbleContent>
        </Bubble>
        {children}
      </TutorMessage>
    </article>
  );
}

export const SENDING_TURN_ID = "sending";

export function SendingTurn({
  identity,
  page = false,
  question,
}: {
  identity: TutorIdentity;
  page?: boolean;
  question: string;
}) {
  const { state } = useLessonQuestionController();
  const last = state.questions.at(-1)?.context ?? null;

  return (
    <Turn
      about={state.context}
      answer={<Thinking />}
      identity={identity}
      newTopic={!isSameTopic(last, state.context)}
      page={page}
      question={question}
    />
  );
}

type ThreadQuestion = LessonQuestionController["state"]["questions"][number];

/** A plan change a teaching change applies sits inside that change's card, which owns the one decision. */
function TurnCards({
  question,
  renderPlanChange,
  toolOffer,
}: {
  question: ThreadQuestion;
  renderPlanChange?: TutorCards["renderPlanChange"];
  toolOffer?: React.ReactNode;
}) {
  const { answerPlanChange, latestOffer } = useLessonQuestionController();
  const { figure, planChange, teachingChange } = question;
  const changeOwnsPlan = Boolean(teachingChange?.reach.includes("plan"));
  const variant = question === latestOffer ? "default" : "outline";

  const planCard =
    planChange &&
    renderPlanChange?.({
      change: planChange,
      embedded: changeOwnsPlan,
      onAnswered: answerPlanChange,
    });

  return (
    <>
      {teachingChange ? (
        <TutorActionVariant value={variant}>
          <TutorTeachingCard
            change={teachingChange}
            plan={changeOwnsPlan ? planCard : null}
            question={question}
          />
        </TutorActionVariant>
      ) : (
        figure && <TutorFigure figure={figure} />
      )}
      {!changeOwnsPlan && <TutorActionVariant value={variant}>{planCard}</TutorActionVariant>}
      <TutorActionVariant value={planChange?.status === "proposed" ? "outline" : variant}>
        {toolOffer}
      </TutorActionVariant>
    </>
  );
}

/** `previous`: the question before it in the thread, whose topic it may share. */
export function QuestionTurn({
  identity,
  page = false,
  previous = null,
  question,
  renderPlanChange,
  toolOffer,
}: {
  identity: TutorIdentity;
  page?: boolean;
  previous?: ThreadQuestion | null;
  question: ThreadQuestion;
  renderPlanChange?: TutorCards["renderPlanChange"];
  toolOffer?: React.ReactNode;
}) {
  const { checkAnswer, retryAnswer, state } = useLessonQuestionController();
  const { activeQuestionId, answerError } = state;
  const answering = state.questions.filter(isLessonQuestionAnswerInProgress).length;
  const busy = activeQuestionId !== null || state.creating !== null;

  return (
    <Turn
      about={question.context}
      answer={
        <QuestionAnswer
          answer={question.answer}
          checkAgainDisabled={busy || answering > 1}
          disabled={busy || answering > 0}
          error={answerError?.questionId === question.id ? answerError.reason : null}
          isLocallyStreaming={activeQuestionId === question.id}
          linksVerified={!state.streamedAnswerIds.includes(question.id)}
          onCheckAgain={() => void checkAnswer(question.id)}
          onRetry={() => void retryAnswer(question.id)}
          status={question.status}
        />
      }
      identity={identity}
      newTopic={!isSameTopic(previous?.context ?? null, question.context)}
      page={page}
      question={question.question}
    >
      {showsTutorCards(question) && (
        <TurnCards question={question} renderPlanChange={renderPlanChange} toolOffer={toolOffer} />
      )}
      <MemoryUpdate changes={state.memoryChanges[question.id]} />
    </Turn>
  );
}
