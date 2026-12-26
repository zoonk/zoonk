"use client";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { ConversationLive } from "@zoonk/learn/language/conversation/conversation-live";
import { MockScreen } from "@zoonk/learn/mock/mock-screen";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { useMemo } from "react";
import { type DemoReviewStory } from "../../../../demo/demo-practice-story";
import { toStillCall } from "../../../../demo/still-call";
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

  return (
    <ConversationLive
      call={toStillCall({ elapsedSeconds: 74, turns })}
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
