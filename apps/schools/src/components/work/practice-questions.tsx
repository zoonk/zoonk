"use client";

import { type seePracticeQuestions } from "@zoonk/core/schools/work/see-practice-questions";
import { ItemLine, ItemSupport } from "@zoonk/learn/questions/item-text";
import { SpeechStatusIcon, useSpeechActionLabel } from "@zoonk/learn/speech/speech-parts";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useSpokenAudio } from "@zoonk/learn/speech/use-spoken-audio";
import { Button } from "@zoonk/ui/components/button";
import { Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { TestChoices } from "../tests/test-choices";

type Question = z.output<typeof seePracticeQuestions.output>[number];

/** Says a question as a child who doesn't read yet hears it. */
function HearButton({ audioUrl, language }: { audioUrl: string; language: string }) {
  const t = useExtracted();
  const { cancel, speak, state } = useSpokenAudio(language);
  const isOn = state.status === "loading" || state.status === "playing";

  const label = useSpeechActionLabel(
    state,
    t({ description: "[play-sound] A button that plays a sound.", message: "Listen" }),
  );

  return (
    <Button
      aria-busy={state.status === "loading"}
      aria-label={label}
      onClick={() => (isOn ? cancel() : speak({ segments: [{ audioUrl, text: null }] }))}
      size="icon-lg"
      type="button"
      variant="outline"
    >
      <SpeechStatusIcon idle={<Volume2Icon aria-hidden="true" />} state={state} />
    </Button>
  );
}

function AskedQuestion({
  question: { audioUrl, choices, language, support, text },
}: {
  question: Question;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 leading-6 font-medium wrap-anywhere" lang={language}>
          <ItemLine locale={language} text={text} />
        </p>
        {audioUrl && <HearButton audioUrl={audioUrl} language={language} />}
      </div>
      <ItemSupport {...support} locale={language} />
      <TestChoices choices={choices} language={language} />
    </div>
  );
}

/** What a practice asks, as its teacher reads it before giving it: every answer, with the right one marked. */
export function PracticeQuestions({ questions }: { questions: readonly Question[] }) {
  return (
    <SpeechPlayerProvider voice={null}>
      <ol className="divide-border/60 flex flex-col divide-y">
        {questions.map((question, index) => (
          <li className="flex gap-3 py-4" key={question.itemId}>
            <span
              aria-hidden="true"
              className="text-muted-foreground w-5 shrink-0 font-mono text-sm leading-6 tabular-nums"
            >
              {index + 1}
            </span>
            <AskedQuestion question={question} />
          </li>
        ))}
      </ol>
    </SpeechPlayerProvider>
  );
}
