"use client";

import { usePlacedQuestionOption } from "@zoonk/learn/_components/question-option";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { TaskHeaderMenu, useTaskAsideShown } from "@zoonk/learn/_components/task-header";
import {
  TaskStudyBlockSkipItem,
  useStudyBlockSkip,
} from "@zoonk/learn/session/study-block-skip-menu";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSwitchItem,
} from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import {
  CaseSensitiveIcon,
  NetworkIcon,
  PenOffIcon,
  SparklesIcon,
  Volume2Icon,
  ZapIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState, useTransition } from "react";
import { getPlayStep } from "../activities/play/play-progress";
import { focusLessonAfterTurn } from "./_utils/lesson-focus";
import { isNumberAnswer } from "./_utils/number-answer";
import { LessonMapSheet } from "./controls/lesson-map-sheet";
import {
  useLessonPlayer,
  useLessonPlayerConfig,
  useShowsWritingAlternatives,
} from "./lesson-player-context";
import { useLessonInteraction } from "./lesson-player-interaction";

function useMapSheet(isDone: boolean) {
  const { setPaused } = useLessonInteraction();
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);

  function change(next: boolean) {
    openRef.current = next;
    setOpen(next);
    setPaused(next);
  }

  const closeIfOpen = useEffectEvent(() => {
    if (openRef.current) {
      change(false);
    }
  });

  useEffect(() => {
    if (!isDone) {
      closeIfOpen();
    }
  }, [isDone]);

  function onMenuOpenChange(menuOpen: boolean) {
    setPaused(menuOpen || openRef.current);
  }

  return { change, onMenuOpenChange, open };
}

function AiNote() {
  const t = useExtracted();

  return (
    <DropdownMenuLabel className="flex items-start gap-2.5" data-slot="lesson-ai-note">
      <span className="flex h-lh w-4 shrink-0 items-center justify-center">
        <SparklesIcon aria-hidden="true" className="size-3.5" />
      </span>
      {t("Made with AI. It may contain mistakes.")}
    </DropdownMenuLabel>
  );
}

/** A written answer still open can be left out, with every other writing question of the day. */
function useCanSkipWriting(): boolean {
  const showsAlternatives = useShowsWritingAlternatives();
  const { screen, state } = useLessonPlayer();
  const { step } = screen;

  return (
    step?.kind === "typedAnswer" &&
    state.phase === "playing" &&
    showsAlternatives &&
    !isNumberAnswer(step.content.acceptedAnswers)
  );
}

function SoundsItem() {
  const t = useExtracted();
  const { savingSounds, setSoundsEnabled, soundsEnabled } = useLessonPlayerConfig();

  return (
    <DropdownMenuSwitchItem
      checked={soundsEnabled}
      disabled={savingSounds}
      onCheckedChange={setSoundsEnabled}
    >
      <Volume2Icon aria-hidden="true" />
      {t("Sounds")}
    </DropdownMenuSwitchItem>
  );
}

/** On for a Latin reader of a language the learner can also read in another script. */
function LatinLettersItem() {
  const t = useExtracted();
  const { adapters, lesson } = useLessonPlayerConfig();
  const { state } = useLessonPlayer();
  const saveFailed = useChangeSaveFailed();
  const [, startSwitching] = useTransition();
  const [shownScript, showScript] = useOptimistic(lesson.readingScript);
  const { setReadingScript } = adapters;
  const latin = lesson.scriptChoices.find((choice) => choice.code === "Latn");
  const other = lesson.scriptChoices.find((choice) => choice.code !== "Latn");

  if (!setReadingScript || !latin || !other) {
    return null;
  }

  const switchTo = (script: typeof latin.code) =>
    startSwitching(async () => {
      showScript(script);
      const { data: saved } = await safeAsync(() => setReadingScript(script));

      if (!saved) {
        saveFailed();
      }
    });

  return (
    <DropdownMenuSwitchItem
      checked={shownScript === latin.code}
      // An answer being checked comes back in the letters it was sent in, so the switch waits for it.
      disabled={state.phase === "checking"}
      onCheckedChange={(checked) => switchTo(checked ? latin.code : other.code)}
    >
      <CaseSensitiveIcon aria-hidden="true" />
      {t({
        description:
          "In the lesson's menu: shows a language such as Serbian in the Latin alphabet instead of Cyrillic",
        message: "Latin letters",
      })}
    </DropdownMenuSwitchItem>
  );
}

export function LessonScreenMenu() {
  const t = useExtracted();
  const { lesson, rules, slots } = useLessonPlayerConfig();
  const { actions, screen, state } = useLessonPlayer();
  const canSkipWriting = useCanSkipWriting();
  const option = usePlacedQuestionOption();
  const skip = useStudyBlockSkip();
  const isDone = state.phase === "completed";
  const mapSheet = useMapSheet(isDone);
  const asideShown = useTaskAsideShown();

  if (!screen.step && !isDone && state.phase !== "map") {
    return null;
  }

  const showsMap = isDone && lesson.summary && (slots.completion || !asideShown);

  const reportItem =
    screen.step && slots.reportMenuItem?.({ contentId: screen.step.id, contentKind: "step" });

  return (
    <>
      <TaskHeaderMenu onOpenChange={mapSheet.onMenuOpenChange}>
        {!getPlayStep(screen) && (
          <>
            <DropdownMenuGroup>
              <AiNote />
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
          </>
        )}
        <SoundsItem />
        {slots.renderSettingItem?.()}
        <LatinLettersItem />
        {option}

        {canSkipWriting && (
          <DropdownMenuItem
            onClick={() => {
              actions.skipWriting();
              focusLessonAfterTurn();
            }}
          >
            <PenOffIcon aria-hidden="true" />
            {t("Skip writing questions today")}
          </DropdownMenuItem>
        )}

        {screen.canKnowThis && !rules?.asksEverything && (
          <DropdownMenuItem onClick={actions.knowThis}>
            <ZapIcon aria-hidden="true" />
            {t("I already know this")}
          </DropdownMenuItem>
        )}

        {showsMap && (
          <DropdownMenuItem aria-haspopup="dialog" onClick={() => mapSheet.change(true)}>
            <NetworkIcon aria-hidden="true" />
            {t("Lesson map")}
          </DropdownMenuItem>
        )}

        {reportItem}

        {skip && !isDone && (
          <>
            <DropdownMenuSeparator />
            <TaskStudyBlockSkipItem />
          </>
        )}
      </TaskHeaderMenu>

      {lesson.summary && (
        <LessonMapSheet
          drawing={lesson.drawing}
          map={lesson.summary}
          onOpenChange={mapSheet.change}
          open={mapSheet.open}
          title={lesson.title}
        />
      )}
    </>
  );
}
