"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { useHugLines } from "@zoonk/ui/hooks/use-hug-lines";
import { useExtracted } from "next-intl";
import { getTextDirection } from "../../components/_utils/text-direction";
import { RomanizationText } from "../../components/romanization-text";
import { useLessonPlayerConfig } from "../lesson-player-context";
import { type PlayableLanguageStep } from "../lesson-player-types";

type Line = {
  romanization?: string | null;
  speaker: "them" | "you";
  text: string;
  translation?: string;
};

function ConversationLine({ language, line }: { language: string; line: Line }) {
  const t = useExtracted();
  const hugRef = useHugLines<HTMLDivElement>();

  const words = (
    <>
      <span className="sr-only">
        {line.speaker === "them"
          ? t({
              description:
                "[spoken-lead-in] Read by a screen reader before the other person's line in a lesson's conversation.",
              message: "They say:",
            })
          : t({
              description:
                "[spoken-lead-in] Read by a screen reader before one of the learner's earlier lines in a lesson's conversation.",
              message: "You said:",
            })}{" "}
      </span>
      <span dir={getTextDirection(language)} lang={language}>
        {line.text}
      </span>
      <RomanizationText>{line.romanization}</RomanizationText>
      {line.translation && line.translation !== line.text && (
        <span className="text-muted-foreground text-sm">{line.translation}</span>
      )}
    </>
  );

  return (
    <li className="flex flex-col">
      {line.speaker === "them" ? (
        <Bubble variant="outline">
          <BubbleContent
            className="text-reading flex flex-col gap-0.5 rounded-bl-sm leading-normal"
            ref={hugRef}
          >
            {words}
          </BubbleContent>
        </Bubble>
      ) : (
        <LearnerBubble className="flex flex-col gap-0.5" ref={hugRef}>
          {words}
        </LearnerBubble>
      )}
    </li>
  );
}

/** Explain holds the whole conversation so far, the learner's reply last, each line with its meaning. */
export function ReplyConversation({ step }: { step: PlayableLanguageStep }) {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const { sentence } = step.exercise;
  const { thread } = parseStepContent("reply", step.exercise.content);
  const language = lesson.targetLanguage ?? lesson.language;

  const lines: Line[] = sentence
    ? [
        ...thread,
        {
          romanization: sentence.romanization,
          speaker: "you",
          text: sentence.sentence,
          translation: sentence.translation,
        },
      ]
    : thread;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm font-medium">{t("The conversation so far")}</p>
      <ol className="flex flex-col gap-2">
        {lines.map((line, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A conversation's lines are fixed and can repeat, so their place is their identity.
          <ConversationLine key={index} language={language} line={line} />
        ))}
      </ol>
    </div>
  );
}
