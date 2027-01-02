"use client";

import { MAX_TYPED_ANSWER_LENGTH } from "@zoonk/core/lesson-player/contract";
import { useLanguageNameInSentence } from "@zoonk/learn/_utils/use-language-name";
import { focusOnPointer, usesOnScreenKeyboard } from "@zoonk/learn/questions/answer-field";
import { SignKey } from "@zoonk/learn/questions/sign-key";
import { InputGroup, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Textarea } from "@zoonk/ui/components/textarea";
import { ignoreHeldEnter } from "@zoonk/ui/hooks/use-keyboard";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef } from "react";
import { EnterHint } from "../../components/enter-hint";
import { focusLessonAfterTurn } from "../_utils/lesson-focus";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";

function AnswerHint({ id, isNumber }: { id: string; isNumber: boolean }) {
  const { state } = useLessonPlayer();
  const { targetLanguage } = useLessonPlayerConfig().lesson;

  if (isNumber || state.phase !== "playing") {
    return null;
  }

  // A line in the language they're learning never takes a second one, and Check shows its key.
  return <EnterHint action="check" id={id} spoken={Boolean(targetLanguage)} />;
}

export function LessonAnswerField({
  autoFocusOnPointer = false,
  isLocked,
  isNumber = false,
  label,
  onChange,
  value,
}: {
  autoFocusOnPointer?: boolean;
  isLocked: boolean;
  isNumber?: boolean;
  label: string;
  onChange: (text: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const hintId = useId();
  const { actions, screen, state } = useLessonPlayer();
  const { targetLanguage } = useLessonPlayerConfig().lesson;
  const languageName = useLanguageNameInSentence();
  const fieldRef = useRef<HTMLDivElement>(null);
  const isChecking = state.phase === "checking";
  const isGraded = state.phase === "feedback";

  useEffect(() => {
    if (autoFocusOnPointer) {
      focusOnPointer(fieldRef.current?.querySelector<HTMLElement>("input, textarea") ?? null);
    }
  }, [autoFocusOnPointer]);

  // An on-screen keyboard would hide the check, so it closes as the check starts. A physical one
  // stays in the field until the verdict, so a check that fails leaves the answer ready to edit.
  useEffect(() => {
    const isTyping = fieldRef.current?.contains(document.activeElement);

    if (isTyping && (isGraded || (isChecking && usesOnScreenKeyboard()))) {
      focusLessonAfterTurn();
    }
  }, [isChecking, isGraded]);

  function pressEnter() {
    if (!screen.primary || screen.primary.disabled) {
      // "Done" with nothing to check still puts the keyboard away.
      if (usesOnScreenKeyboard()) {
        focusLessonAfterTurn();
      }

      return;
    }

    if (screen.primary.action === "check") {
      actions.check();
      return;
    }

    actions.continue();
  }

  const typeEnter = useEffectEvent(pressEnter);
  const shiftEnter = useRef(false);

  // A phone keyboard can send Enter while it's still composing the word, which keydown skips so
  // Japanese and Korean keyboards can confirm a word with it. The line break it would type is Enter.
  useEffect(() => {
    const field = isNumber ? null : fieldRef.current?.querySelector("textarea");

    function catchLineBreak(event: InputEvent) {
      const isLineBreak =
        event.inputType === "insertLineBreak" || event.inputType === "insertParagraph";

      if (isLineBreak && !shiftEnter.current) {
        event.preventDefault();
        typeEnter();
      }
    }

    field?.addEventListener("beforeinput", catchLineBreak);
    return () => field?.removeEventListener("beforeinput", catchLineBreak);
  }, [isNumber]);

  function handleKeyDown(event: React.KeyboardEvent) {
    shiftEnter.current = event.key === "Enter" && event.shiftKey;

    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }

    ignoreHeldEnter(event);

    if (event.defaultPrevented) {
      return;
    }

    event.preventDefault();
    pressEnter();
  }

  return (
    <div className="flex flex-col gap-2" ref={fieldRef}>
      {isNumber ? (
        <InputGroup className="has-[input:read-only]:bg-muted h-12 w-48 has-[input:read-only]:border-transparent">
          <SignKey disabled={isLocked} onChange={onChange} text={value} />

          <InputGroupInput
            aria-describedby={hintId}
            aria-label={label}
            autoComplete="off"
            className="text-base tabular-nums sm:text-lg"
            enterKeyHint="done"
            inputMode="decimal"
            maxLength={MAX_TYPED_ANSWER_LENGTH}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("Your answer")}
            readOnly={isLocked}
            value={value}
          />
        </InputGroup>
      ) : (
        <Textarea
          aria-describedby={hintId}
          aria-label={label}
          // The learner's keyboard may speak another language, whose corrections rewrite right words, and
          // no browser can switch a keyboard's language.
          autoCorrect={targetLanguage ? "off" : undefined}
          dir={targetLanguage ? "auto" : undefined}
          className="read-only:bg-muted min-h-28 text-base read-only:border-transparent sm:text-lg"
          enterKeyHint="done"
          maxLength={MAX_TYPED_ANSWER_LENGTH}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            targetLanguage
              ? t({
                  description:
                    "Asks a language learner to write a line, in the same tone as “Write your answer”. {language} is the language they're learning.",
                  message: "Write in {language}",
                  values: { language: languageName(targetLanguage) },
                })
              : t("Write your answer")
          }
          readOnly={isLocked}
          spellCheck={targetLanguage ? false : undefined}
          value={value}
        />
      )}

      <AnswerHint id={hintId} isNumber={isNumber} />
    </div>
  );
}
