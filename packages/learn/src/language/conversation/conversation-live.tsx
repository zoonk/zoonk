"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { LearnerBubble } from "@zoonk/ui/components/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@zoonk/ui/components/message-scroller";
import { cn } from "@zoonk/ui/lib/utils";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { ArrowDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TaskHeaderTitle, useTaskAsideShown } from "../../_components/task-header";
import { TaskBody } from "../../_components/task-layout";
import { formatClock } from "../../_utils/clock";
import { TaskFrame } from "../../shell/task-frame";
import { useTaskRoleNoun } from "../exam-speaking/exam-speaking-labels";
import { TaughtText } from "../taught-text";
import { CallAnnouncer, CallControls, CallTurn } from "./call-control";
import { CallGoalsSheet, CallObjectives, countMetGoals } from "./call-objectives";
import { Phrases, PhrasesSheet } from "./call-phrases";
import { CallEndedStatus } from "./call-problem";
import { TypedReply } from "./call-reply";
import { CharacterRow } from "./conversation-parts";
import { PartCount } from "./part-count";
import { type LiveCall } from "./use-live-call";

const SECONDS_PER_MINUTE = 60;
const PERCENT = 100;
const NO_BREAK_SPACE = "\u00A0";

export type CallEnding = { onRetry: () => void; state: "failed" | "saving" };

function Transcript({
  call,
  conversation,
}: {
  call: LiveCall;
  conversation: LanguageConversationView;
}) {
  const t = useExtracted();

  return (
    <MessageScrollerContent
      aria-label={t("Conversation")}
      aria-live="off"
      className="h-auto min-h-0 gap-3"
    >
      {call.turns.map((turn, index) =>
        turn.speaker === "learner" ? (
          <LearnerBubble
            // oxlint-disable-next-line react/no-array-index-key -- Transcript bubbles are stateless and fragments have no stable ids.
            key={index}
          >
            <span className="sr-only">{t("You:")} </span>
            <TaughtText language={conversation.targetLanguage}>
              {keepSpacedMarks(
                inReadingScript({
                  language: conversation.targetLanguage,
                  script: conversation.readingScript ?? null,
                  text: turn.text,
                }),
              )}
            </TaughtText>
          </LearnerBubble>
        ) : (
          <p
            className="text-reading max-w-[80%] self-start leading-relaxed"
            // oxlint-disable-next-line react/no-array-index-key -- Transcript bubbles are stateless and fragments have no stable ids.
            key={index}
          >
            <span className="sr-only">{`${conversation.character.name}:`} </span>
            <TaughtText language={conversation.targetLanguage}>
              {keepSpacedMarks(turn.text)}
            </TaughtText>
          </p>
        ),
      )}
    </MessageScrollerContent>
  );
}

function CallBody({
  call,
  conversation,
}: {
  call: LiveCall;
  conversation: LanguageConversationView;
}) {
  const t = useExtracted();
  const roleNoun = useTaskRoleNoun();
  const { character, examTask } = conversation;

  return (
    <MessageScroller>
      {/* The scroller keeps the newest line in place; the browser's own anchoring would move it twice. */}
      <MessageScrollerViewport
        aria-label={t("Call")}
        className="bar-scroller scroll-smooth [overflow-anchor:none] motion-reduce:scroll-auto"
      >
        <TaskBody>
          <CharacterRow
            detail={examTask ? roleNoun(examTask.task.role) : character.role}
            name={character.name}
            place={examTask ? undefined : character.place}
            talking={Boolean(call.turn?.characterSpeaking)}
          />

          <Transcript call={call} conversation={conversation} />
        </TaskBody>
      </MessageScrollerViewport>
      <MessageScrollerButton aria-label={t("Scroll to latest")} behavior="auto">
        <ArrowDownIcon aria-hidden="true" />
      </MessageScrollerButton>
    </MessageScroller>
  );
}

function LiveDot({ live }: { live: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "me-1.5 inline-block size-2 rounded-full align-[0.05em] transition-colors duration-150 motion-reduce:transition-none",
        live ? "bg-success" : "bg-muted-foreground/40",
      )}
    />
  );
}

function ExamClock({ live, remaining }: { live: boolean; remaining: number | null }) {
  const t = useExtracted();

  if (remaining === null) {
    return NO_BREAK_SPACE;
  }

  return (
    <>
      <LiveDot live={live} />
      <span className="font-sans">
        {t("{time} left", { time: formatClock(remaining * MS_PER_SECOND) })}
      </span>
    </>
  );
}

function useCallProgress({
  call,
  conversation,
}: {
  call: LiveCall;
  conversation: LanguageConversationView;
}) {
  const t = useExtracted();
  const callSeconds = conversation.minutes * SECONDS_PER_MINUTE;
  const remaining = Math.max(0, callSeconds - call.elapsedSeconds);

  return {
    label: t({
      description: "[call-timer] Labels the timer or time progress for the current voice call.",
      message: "Call time",
    }),
    remaining,
    value: (remaining / callSeconds) * PERCENT,
  };
}

export function ConversationLive({
  call,
  conversation,
  ending = null,
  grading,
  onEnd,
}: {
  call: LiveCall;
  conversation: LanguageConversationView;
  ending?: CallEnding | null;
  grading: boolean;
  onEnd: () => void;
}) {
  const t = useExtracted();
  const { objectives } = conversation;
  const test = objectives !== undefined;
  const asideShown = useTaskAsideShown() && test;
  const [phrasesOpen, setPhrasesOpen] = useState(false);
  const { remaining, ...progress } = useCallProgress({ call, conversation });
  const { character, examTask } = conversation;
  const showClock = test && call.turn !== null && !ending;
  const goalsTitle = examTask ? t("Your task") : t("Call goals");

  const goalsMet = test && (
    <PartCount done={countMetGoals(conversation, call.metLabels)} total={objectives.length} />
  );

  const help = () => {
    setPhrasesOpen(true);
  };

  return (
    <MessageScrollerProvider autoScroll>
      <TaskFrame
        aside={
          test
            ? {
                children: (
                  <>
                    <CallObjectives
                      conversation={conversation}
                      met={call.metLabels}
                      titled={false}
                    />
                    {phrasesOpen && <Phrases conversation={conversation} />}
                  </>
                ),
                label: t("Call goals and phrases"),
                meta: examTask ? undefined : goalsMet,
                title: examTask ? undefined : goalsTitle,
              }
            : undefined
        }
        exitHref={null}
        fit="always"
        footer={
          <div className="lg:max-w-column flex w-full flex-col gap-3 lg:mx-auto lg:px-4">
            <CallAnnouncer
              call={call}
              ended={ending?.state === "saving"}
              grading={grading}
              name={character.name}
            />
            {ending ? (
              <CallEndedStatus grading={grading} onRetry={ending.onRetry} state={ending.state} />
            ) : (
              <>
                <CallTurn call={call} conversation={conversation} />
                <TypedReply call={call} />
                <CallControls
                  call={call}
                  helpPopup={asideShown ? undefined : "dialog"}
                  onEnd={onEnd}
                  onHelp={help}
                />
              </>
            )}
          </div>
        }
        headerTitle={
          <TaskHeaderTitle
            announce={false}
            detail={
              test ? (
                <ExamClock live={call.phase === "live"} remaining={showClock ? remaining : null} />
              ) : undefined
            }
            title={conversation.title}
          />
        }
        progress={showClock ? progress : undefined}
      >
        {test && !asideShown && (
          <CallGoalsSheet
            conversation={conversation}
            met={call.metLabels}
            goalsTitle={goalsTitle}
            goalsMet={goalsMet}
          />
        )}
        <CallBody call={call} conversation={conversation} />
      </TaskFrame>

      {!asideShown && (
        <PhrasesSheet
          conversation={conversation}
          onOpenChange={setPhrasesOpen}
          open={phrasesOpen}
        />
      )}
    </MessageScrollerProvider>
  );
}
