"use client";
import { type checkLanguageStart } from "@zoonk/core/schools/language/placement";
import { useSpokenAudio } from "@zoonk/learn/speech/use-spoken-audio";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { type CheckAnswer } from "./student-lesson";

type Question = NonNullable<z.output<typeof checkLanguageStart.output>["question"]>;
export function StartingQuestion({
  language,
  question,
  answer,
  pending,
}: {
  language: string;
  question: Question;
  answer: (answer: CheckAnswer) => void;
  pending: boolean;
}) {
  const t = useExtracted();
  const speech = useSpokenAudio(language);
  const [selected, setSelected] = useState<number[]>([]);
  const { audio, id: questionId, passage, prompt, multiple, options } = question;

  return (
    <fieldset disabled={pending} className="flex flex-col gap-3">
      <legend className="mb-4 text-xl font-semibold">{prompt}</legend>
      {passage && <p className="bg-muted rounded-xl p-4">{passage}</p>}
      {audio && (
        <Button
          variant="outline"
          onClick={() => speech.speak({ segments: [{ audioUrl: audio, text: null }] })}
        >
          {t("Listen")}
        </Button>
      )}
      {options.map((word, index) => (
        <Button
          key={word}
          variant={selected.includes(index) ? "default" : "outline"}
          aria-pressed={multiple ? selected.includes(index) : undefined}
          onClick={() => {
            if (!multiple) {
              answer({ answerIndex: index, questionId });
              return;
            }

            setSelected(
              selected.includes(index) ? selected.filter((i) => i !== index) : [...selected, index],
            );
          }}
        >
          {word}
        </Button>
      ))}
      {multiple && (
        <Button
          disabled={selected.length === 0}
          onClick={() => answer({ answerIndices: selected, questionId })}
        >
          {t("Next")}
        </Button>
      )}
      <Button variant="ghost" onClick={() => answer({ answerIndex: null, questionId })}>
        {t("I don’t know")}
      </Button>
    </fieldset>
  );
}
