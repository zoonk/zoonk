"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SentReply } from "@zoonk/core/player/contracts/sent-reply";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { Bubble, BubbleContent } from "@zoonk/ui/components/bubble";
import { LearnerBubble } from "@zoonk/ui/components/message";
import { useHugLines } from "@zoonk/ui/hooks/use-hug-lines";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { RomanizationText } from "../../components/romanization-text";
import { getSentReplies, getSentReply } from "../_utils/sent-replies";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type PlayableLanguageStep } from "../lesson-player-types";
import { type ShownVerdict } from "./lesson-verdict";

type Line = {
  romanization?: string | null;
  speaker: "them" | "you";
  text: string;
  translation?: string;
};

export function ConversationLine({
  language,
  line,
  muted = false,
}: {
  language: string;
  line: Line;
  muted?: boolean;
}) {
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
                "[spoken-lead-in] Read by a screen reader before one of the learner's lines in a lesson's conversation, like a script names who speaks: present tense, the same form as \"They say:\". After a miss the line is the right reply, which the learner didn't say.",
              message: "You say:",
            })}{" "}
      </span>
      <TaughtText language={language}>{keepSpacedMarks(line.text)}</TaughtText>
      <RomanizationText>{line.romanization}</RomanizationText>
      {!muted && line.translation && line.translation !== line.text && (
        <span className="text-muted-foreground text-sm">{keepSpacedMarks(line.translation)}</span>
      )}
    </>
  );

  return (
    <li className="flex flex-col">
      {line.speaker === "them" ? (
        <Bubble variant="outline">
          <BubbleContent
            className={cn(
              "flex flex-col rounded-bl-sm",
              muted ? "text-muted-foreground" : "text-reading gap-0.5 leading-normal",
            )}
            ref={hugRef}
          >
            {words}
          </BubbleContent>
        </Bubble>
      ) : (
        <LearnerBubble
          className={cn("flex flex-col", muted ? "text-muted-foreground text-sm" : "gap-0.5")}
          ref={hugRef}
        >
          {words}
        </LearnerBubble>
      )}
    </li>
  );
}

/** The learner's line as they sent it; another reply's meaning would read wrong under it. */
function sentLine(line: Line, sent: SentReply | null | undefined): Line {
  return sent && sent.text !== line.text ? { ...line, ...sent, translation: undefined } : line;
}

/**
 * Explain holds the whole conversation so far, the learner's reply last, each line with its
 * meaning. The learner's lines show what they sent, where this device knows it.
 */
export function ReplyConversation({
  shown,
  step,
}: {
  shown: ShownVerdict;
  step: PlayableLanguageStep;
}) {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const sentReplies = getSentReplies(useLessonPlayer().played);
  const { sentence } = step.exercise;
  const { thread } = parseStepContent("reply", step.exercise.content);
  const language = lesson.targetLanguage ?? lesson.language;

  const earlier = thread.map((line) =>
    line.speaker === "you" ? sentLine(line, sentReplies.get(line.text)) : line,
  );

  const lines: Line[] = sentence
    ? [
        ...earlier,
        sentLine(
          {
            romanization: sentence.romanization,
            speaker: "you",
            text: sentence.sentence,
            translation: sentence.translation,
          },
          getSentReply(shown),
        ),
      ]
    : earlier;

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
