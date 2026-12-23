"use client";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { ConversationLive } from "@zoonk/learn/language/conversation/conversation-live";
import { MockScreen } from "@zoonk/learn/mock/mock-screen";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ComponentProps, useMemo } from "react";
import { type DemoReviewStory } from "../../../../demo/demo-practice-story";
import { timed } from "../../../../store/store-mock";

const ignore = () => null;
const empty = () => Promise.resolve(null);

export function LiveExample({ conversation }: { conversation: LanguageConversationView }) {
  const spanish = conversation.targetLanguage === "es";

  const turns = [
    { speaker: "character" as const, text: conversation.openingLine },
    {
      speaker: "learner" as const,
      text: spanish ? "Sí. ¿Cuánto es de renta?" : "Yes. How much is the rent?",
    },
    {
      speaker: "character" as const,
      text: spanish ? "Son ocho mil pesos al mes." : "It’s £900 a month.",
    },
    {
      speaker: "learner" as const,
      text: spanish ? "¿Incluye la luz?" : "Is the electricity included?",
    },
  ];

  const call: ComponentProps<typeof ConversationLive>["call"] = {
    continuing: false,
    elapsedSeconds: 74,
    end: ignore,
    error: null,
    finish: empty,
    getCallSoFar: () => ({
      connectionId: null,
      cuesSent: 0,
      spokenMs: 74_000,
      turns: turns.map((turn) => ({ ...turn, startMs: null, transcriptId: null })),
    }),
    leave: ignore,
    limit: null,
    micBlocked: false,
    microphoneProblem: null,
    muted: false,
    onTyping: ignore,
    phase: "live",
    reconnecting: false,
    sendText: ignore,
    settle: empty,
    start: () => Promise.resolve(),
    toggleMute: ignore,
    turn: {
      characterSpeaking: false,
      greeted: true,
      learnerSpeaking: false,
      quietHint: false,
      reason: null,
      saidGoodbye: false,
      spokeOutLoud: true,
    },
    turns,
  };

  return (
    <ConversationLive
      call={call}
      conversation={conversation}
      grading={false}
      metLabels={[]}
      onEnd={ignore}
    />
  );
}

export function TimedExample({
  review,
  locale,
}: {
  review: DemoReviewStory;
  locale?: SupportedLocale;
}) {
  const mock = useMemo(() => timed(review, locale), [review, locale]);

  return (
    <MockScreen
      actions={{
        adapt: empty,
        answer: empty,
        endBreak: empty,
        exportFile: empty,
        finish: empty,
        gradeEssays: empty,
        onEssayGraded: ignore,
        play: empty,
        readResult: empty,
        refresh: ignore,
        startSpeaking: empty,
        submit: empty,
      }}
      buddy={null}
      hrefs={{ again: "#", continue: "#", exit: "#", mistakes: () => "#", speakingTask: () => "#" }}
      mock={mock}
    />
  );
}
