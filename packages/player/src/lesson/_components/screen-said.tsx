"use client";

import {
  type GrammarTip,
  type StepContentByKind,
  parseStepContent,
} from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useTipLeads } from "@zoonk/learn/language/grammar-tip/use-tip-leads";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { isMicrophoneHeld } from "@zoonk/ui/lib/audio-session";
import { isSameLanguage } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { Fragment, useEffect, useEffectEvent, useState } from "react";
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

/** The screen the learner is on, and whether they've yet to hear it. */
export type ScreenArrival = { isNew: boolean; onSaid: () => void; visit: string };

/**
 * New each time the learner moves to another screen, until it's said: one drawn again, as in
 * another script, says nothing. The first one is read as the lesson opens. Call where the lesson
 * stays mounted across screen changes.
 */
export function useScreenArrival(visit: string): ScreenArrival {
  const [seen, setSeen] = useState({ isNew: false, visit });

  if (seen.visit !== visit) {
    setSeen({ isNew: true, visit });
  }

  return {
    isNew: seen.isNew || seen.visit !== visit,
    onSaid: () => setSeen((latest) => ({ ...latest, isNew: false })),
    visit,
  };
}

/**
 * The screen's own sound is heard first. A verdict that came meanwhile matters more than these, and
 * an open microphone would hear them.
 */
function useIsSaying({ isNew, onSaid }: ScreenArrival): boolean {
  const player = useSpeechPlayer();
  const { phase } = useLessonPlayer().state;
  const openedIn = useFirstValue(phase);
  const [isSaying, setIsSaying] = useState(false);

  const start = useEffectEvent(() => setIsSaying(phase === openedIn && !isMicrophoneHeld()));

  const end = useEffectEvent(() => {
    setIsSaying(false);
    onSaid();
  });

  useEffect(() => {
    if (!isNew) {
      return;
    }

    const left = new AbortController();

    const say = async () => {
      await wait(FOCUS_READ_MS);
      await player?.whenQuiet();

      if (left.signal.aborted) {
        return;
      }

      start();
      await wait(TAKEN_MS);

      if (!left.signal.aborted) {
        end();
      }
    };

    void say();
    return () => left.abort();
  }, [isNew, player]);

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

/** A tip's example is a line of its own in the language it teaches, as `GrammarTipSteps` draws it. */
function useTipWords(): (tip: GrammarTip) => ScreenWords[] {
  const { correct, wrong } = useTipLeads();

  return ({ language, steps }) =>
    steps.flatMap(({ mistake, parts, text, translation }) => [
      { text },
      ...(mistake ? [app(wrong), { language, text: mistake }, app(correct)] : []),
      { language, text: parts.map((part) => part.text).join("") },
      { text: translation ?? "" },
    ]);
}

function useStepWords(step: PlayableLibraryStep): ScreenWords[] {
  const t = useExtracted();
  const { companyScreens } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();
  const getLanguageWords = useLanguageWords();
  const getTipWords = useTipWords();

  if (isLanguageStep(step)) {
    return getLanguageWords(step);
  }

  if (step.kind === "explanation" && step.content.tip) {
    return [{ text: step.content.title ?? "" }, ...getTipWords(step.content.tip)];
  }

  // A company's screen shows its name only in the list beside it.
  if (companyScreens && step.kind === "explanation") {
    return [{ text: step.content.text }];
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

function Says({ arrival, words }: { arrival: ScreenArrival; words: readonly ScreenWords[] }) {
  const isSaying = useIsSaying(arrival);

  return <StatusRegion className="sr-only">{isSaying && <SaidWords words={words} />}</StatusRegion>;
}

/** Continue keeps the focus, so a screen reader hears what each new screen says from here. */
export function ScreenSaid({
  arrival,
  step,
}: {
  arrival: ScreenArrival;
  step: PlayableLibraryStep;
}) {
  const presented = usePresentedStep() ?? step;
  return <Says arrival={arrival} key={arrival.visit} words={useStepWords(presented)} />;
}

export function LessonMapSaid({ arrival }: { arrival: ScreenArrival }) {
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
      arrival={arrival}
      words={[
        { isApp: true, text: title },
        ...ideas.flatMap(({ label = "", text }) => [{ text: label }, { text }]),
      ]}
    />
  );
}

export function LessonEndSaid({ arrival }: { arrival: ScreenArrival }) {
  const t = useExtracted();
  return <Says arrival={arrival} words={[{ isApp: true, text: t("Finished") }]} />;
}
