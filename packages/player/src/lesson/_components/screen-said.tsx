"use client";

import {
  type StepContentByKind,
  parseStepContent,
} from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { isSameLanguage } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { Fragment, useEffect, useState } from "react";
import { usePromptAudio } from "../../player-audio-context";
import { isLanguageStep } from "../_utils/lesson-steps";
import { type ScreenWords, getScreenWords } from "../_utils/screen-words";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type PlayableLanguageStep, type PlayableLibraryStep } from "../lesson-player-types";
import { usePresentedStep } from "../lesson-prompt";

/** A screen reader reads the button that took focus, then a change to a region already on the page. */
const FOCUS_READ_MS = 100;

/** Long enough for a screen reader to take the words, which then go: nobody reading on meets them twice. */
const TAKEN_MS = 1000;

const ENDS_IN_PUNCTUATION = /\p{P}$/u;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** The screen's own sound is heard first. A press before its end means the learner moved on. */
function useIsSaying(): boolean {
  const player = useSpeechPlayer();
  const [isSaying, setIsSaying] = useState(false);

  useEffect(() => {
    const left = new AbortController();
    const leave = () => left.abort();

    const say = async () => {
      await wait(FOCUS_READ_MS);
      await player?.whenQuiet();

      if (left.signal.aborted) {
        return;
      }

      document.removeEventListener("click", leave, { capture: true });
      setIsSaying(true);
      await wait(TAKEN_MS);
      setIsSaying(false);
    };

    document.addEventListener("click", leave, { capture: true });
    void say();

    return () => {
      document.removeEventListener("click", leave, { capture: true });
      leave();
    };
  }, [player]);

  return isSaying;
}

function app(text: string): ScreenWords {
  return { isApp: true, text };
}

function useLearned(): (text: string) => ScreenWords {
  const { lesson } = useLessonPlayerConfig();
  return (text) => ({ language: lesson.targetLanguage ?? lesson.language, text });
}

function useBlankWords(): (content: StepContentByKind["fillBlank"]) => ScreenWords[] {
  const t = useExtracted();
  const learned = useLearned();

  return ({ question = "", template }) => {
    const [before = "", ...after] = template.split("[BLANK]");

    const gaps = after.flatMap((text, index) => [
      {
        isApp: true,
        runsOn: true,
        text: t({
          description: "The numbered gap in a fill-in-the-blank sentence, read by screen readers.",
          message: "Blank {position}",
          values: { position: String(index + 1) },
        }),
      },
      { ...learned(text), runsOn: index < after.length - 1 },
    ]);

    return [{ text: question }, { ...learned(before), runsOn: after.length > 0 }, ...gaps];
  };
}

function useReplyWords(): (content: StepContentByKind["reply"]) => ScreenWords[] {
  const t = useExtracted();
  const learned = useLearned();

  const theySay = t({
    description:
      "[spoken-lead-in] Read by a screen reader before the other person's line in a lesson's conversation.",
    message: "They say:",
  });

  return ({ cue, partner, thread }) => [
    { text: partner },
    app(theySay),
    learned(thread.at(-1)?.text ?? ""),
    { text: cue },
  ];
}

function useSentenceWords(): (exercise: SerializedStep) => ScreenWords[] {
  const t = useExtracted();
  const learned = useLearned();
  const audio = usePromptAudio();
  const { language, targetLanguage } = useLessonPlayerConfig().lesson;

  const definesWords =
    targetLanguage !== null && isSameLanguage({ learnerLanguage: language, targetLanguage });

  return ({ kind, sentence, word }) => {
    if (kind === "listening" && (audio || sentence?.readsItself)) {
      return [app(t("What do you hear?"))];
    }

    if (kind === "listening") {
      return [app(t("Translate")), learned(sentence?.sentence ?? "")];
    }

    if (kind === "reading") {
      return [app(t("Translate")), { text: sentence?.translation ?? "" }];
    }

    return [
      app(definesWords ? t("Which one means this?") : t("Translate")),
      { text: word?.translation ?? "" },
    ];
  };
}

function useLanguageWords(): (step: PlayableLanguageStep) => ScreenWords[] {
  const t = useExtracted();
  const learned = useLearned();
  const blankWords = useBlankWords();
  const replyWords = useReplyWords();
  const sentenceWords = useSentenceWords();

  return ({ exercise }) => {
    const { content, kind, word } = exercise;

    switch (kind) {
      case "alphabet": {
        const { pronunciation, readingAid, symbol } = parseStepContent(kind, content);
        return [learned(symbol), { text: readingAid }, { text: pronunciation }];
      }
      case "fillBlank":
        return blankWords(parseStepContent(kind, content));
      case "listening":
      case "reading":
      case "translation":
        return sentenceWords(exercise);
      case "matchColumns": {
        const { question } = parseStepContent(kind, content);
        return [question ? { text: question } : app(t("Match the pairs."))];
      }
      case "multipleChoice": {
        const { context = "", question = "" } = parseStepContent(kind, content);
        return [learned(context), { text: question }];
      }
      case "reply":
        return replyWords(parseStepContent(kind, content));
      case "vocabulary":
        return [learned(word?.word ?? ""), { text: word?.translation ?? "" }];
      default:
        return kind satisfies never;
    }
  };
}

function useStepWords(step: PlayableLibraryStep): ScreenWords[] {
  const t = useExtracted();
  const { state } = useLessonPlayer();
  const getLanguageWords = useLanguageWords();

  if (isLanguageStep(step)) {
    return getLanguageWords(step);
  }

  const words = getScreenWords(step, state);
  return step.kind === "summary" ? [{ isApp: true, text: t("Summary") }, ...words] : words;
}

/** A field that took focus is named by its question, so the question was just heard. */
function wasHeard(text: string): boolean {
  return document.activeElement?.getAttribute("aria-label") === text;
}

function SaidWords({ words }: { words: readonly ScreenWords[] }) {
  const spoken = useSpokenText();
  const { language } = useLessonPlayerConfig().lesson;

  const said = useFirstValue(() =>
    words
      .map((part) => ({ ...part, text: spoken.blocks(part.text) }))
      .filter(({ text }) => text && !wasHeard(text)),
  );

  return said.map(({ isApp, language: own, runsOn, text }, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- What a screen says is fixed and can repeat, so its place is its identity.
    <Fragment key={index}>
      <span lang={isApp ? undefined : (own ?? language)}>
        {runsOn || ENDS_IN_PUNCTUATION.test(text) ? text : `${text}.`}
      </span>{" "}
    </Fragment>
  ));
}

function Says({ words }: { words: readonly ScreenWords[] }) {
  const isSaying = useIsSaying();

  return <StatusRegion className="sr-only">{isSaying && <SaidWords words={words} />}</StatusRegion>;
}

/** Continue keeps the focus, so a screen reader hears what each new screen says from here. */
export function ScreenSaid({ step }: { step: PlayableLibraryStep }) {
  const presented = usePresentedStep() ?? step;
  return <Says words={useStepWords(presented)} />;
}

export function LessonMapSaid() {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const ideas = lesson.summary?.ideas ?? [];

  const title = t({
    description:
      "A small diagram of this lesson's main ideas, drawn by the app. Not the chapter's mind map.",
    message: "Lesson map",
  });

  return (
    <Says
      words={[
        { isApp: true, text: title },
        ...ideas.map(({ label, text }) => ({ text: label || text })),
      ]}
    />
  );
}
