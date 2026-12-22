"use client";

import { LessonRichLine } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useExtracted } from "next-intl";
import { TUTOR_QUOTE_CLASS } from "../../questions/lesson-question-thread-viewport";
import { getTutorQuoteText } from "../_utils/lesson-aside";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type LessonPlayerAnswer } from "../lesson-player-types";

function isWritten(answer: LessonPlayerAnswer | undefined): boolean {
  return answer?.kind === "typedAnswer" || answer?.kind === "spokenAnswer";
}

function Strong({ children }: { children: React.ReactNode }) {
  return <span className="text-foreground font-medium">{children}</span>;
}

function strong(chunks: React.ReactNode) {
  return <Strong>{chunks}</Strong>;
}

export function TutorQuote() {
  const t = useExtracted();
  const { screen, state } = useLessonPlayer();
  const { deferred } = useLessonPlayerConfig();
  const step = deferred?.step ?? screen.step;
  const quoted = step ? getTutorQuoteText(step) : null;

  if (!step || !quoted) {
    return null;
  }

  const answer = state.answers[step.id];
  const result = state.results[step.id];

  const answerText =
    !deferred && state.phase === "feedback" && step.kind !== "hook" ? result?.answerText : null;

  const question = () => <LessonRichLine text={quoted} />;
  const written = isWritten(answer);

  // A pick is lesson text, which may be code, so it shows as the lesson draws it, on one line.
  const picked = () => (
    <Strong>
      <LessonRichLine text={answerText ?? ""} />
    </Strong>
  );

  return (
    <p className={TUTOR_QUOTE_CLASS} data-slot="tutor-quote">
      {!answerText &&
        t.rich({
          description:
            "Heads the study buddy's panel with what the learner is asking about: a question, a lesson's title or the title of a lesson screen.",
          message: "About “<question></question>”",
          values: { question },
        })}

      {answerText &&
        written &&
        t.rich("You wrote <strong>{answer}</strong> on “<question></question>”", {
          answer: answerText,
          question,
          strong,
        })}

      {answerText &&
        !written &&
        t.rich("You picked <strong>{answer}</strong> on “<question></question>”", {
          answer: answerText,
          question,
          strong: picked,
        })}
    </p>
  );
}
