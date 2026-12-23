"use client";

import { type SavedAnswer } from "@zoonk/core/brands/courses/get-brand-lesson";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useExtracted } from "next-intl";
import { type LessonDraft } from "./draft-schema";
import { EditableLine } from "./editable-line";
import { LessonWords } from "./lesson-words";
import { useHintWords } from "./use-hint-words";

function useAskedWords(): (asked: SavedAnswer["asked"]) => string {
  const t = useExtracted();

  return (asked) => {
    if (asked.kind === "answer") {
      return t("When someone answers “{answer}”", { answer: asked.words });
    }

    return {
      deeper: t("When someone taps “Explain in more detail”"),
      example: t("When someone taps “Give me another example”"),
      simpler: t("When someone taps “Explain it more simply”"),
    }[asked.suggestion];
  };
}

/** What people already got back on a screen. It's the same for everyone until the screen changes. */
export function SavedAnswers({
  answers,
  canEdit,
  drafts,
  language,
  onChange,
}: {
  answers: readonly SavedAnswer[];
  canEdit: boolean;
  drafts: LessonDraft["answers"];
  language: string;
  onChange: (answer: SavedAnswer, text: string) => void;
}) {
  const t = useExtracted();
  const hints = useHintWords();
  const toWords = useAskedWords();

  if (answers.length === 0) {
    return null;
  }

  return (
    <QuietDisclosure
      label={t("{count, plural, one {# saved answer} other {# saved answers}}", {
        count: answers.length,
      })}
    >
      <ul className="flex flex-col gap-5 px-2 pt-4 pb-2">
        {answers.map((answer) => {
          const written = drafts[answer.id];
          const text = written?.text ?? answer.text;
          const isTheirs = written && written.was !== answer.text && text !== answer.text;

          return (
            <li className="flex flex-col gap-1.5" key={answer.id}>
              <p className="text-sm font-medium">{toWords(answer.asked)}</p>
              {canEdit ? (
                <EditableLine
                  hint={hints.buddyAnswer}
                  isChanged={text !== answer.text}
                  isMissing={false}
                  language={language}
                  line={{ role: "text", text }}
                  onChange={(next) => onChange(answer, next)}
                  theirs={isTheirs ? answer.text : undefined}
                />
              ) : (
                <LessonWords as="text" language={language} text={text} />
              )}
            </li>
          );
        })}
      </ul>
    </QuietDisclosure>
  );
}
