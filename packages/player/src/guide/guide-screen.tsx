"use client";

import { type GuideTurn } from "@zoonk/core/library/activities/guide/guide-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { TaskActionBar, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import {
  VerdictBar,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
} from "@zoonk/learn/_components/verdict-bar";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { InteractiveStepLayout } from "../components/step-layouts";
import { LessonStepPicture } from "../lesson/_components/lesson-pictures";
import { LessonBody } from "../lesson/_components/lesson-step-text";
import { LESSON_PRIMARY_ID, focusLessonAfterTurn } from "../lesson/_utils/lesson-focus";
import { LessonStepActions } from "../lesson/lesson-step-actions";
import { NO_TAPS, type Tappable, laterScenes } from "./blocks/guide-block";
import { type FreeWork, type ToolControl } from "./blocks/tool-block";
import { GuideAnswer } from "./guide-answer";
import { GuideScene } from "./guide-scene";
import { type GuidedStep } from "./guide-work";
import { KeyboardSound } from "./keyboard-sound";
import { type GuidePlay } from "./use-guide";
import { useIdleHelp } from "./use-idle-help";
import { useRestingValue } from "./use-resting-value";

/** Answered in the bar on a phone, and right under the drawing where the screen is wide. */
const ASKS_IN_BAR = new Set<GuideTurn["move"]["kind"]>(["build", "pick", "type"]);

/** Nothing to be right about. */
const UNJUDGED = new Set<GuideTurn["move"]["kind"]>(["look", "tool"]);

function useTaps(play: GuidePlay, isNudged: boolean): Tappable {
  const { isPast, presses, progress, turn } = play;
  const { move } = turn;

  if (move.kind !== "tap") {
    return NO_TAPS;
  }

  const isLive = !progress.isDone && !isPast;
  const places = new Set(move.places.map(({ id }) => id));

  return {
    canTap: (id) => isLive && places.has(id) && !progress.placed.includes(id),
    found: progress.placed,
    isLive,
    isNudged,
    onTap: (id) => play.press(id),
    presses: presses.length,
    wrong: progress.missed ? (presses.at(-1) ?? null) : null,
  };
}

function useControl(play: GuidePlay): ToolControl | null {
  const { isPast, presses, progress, turn, typing } = play;
  const { move } = turn;

  useRestingValue(play);

  if (move.kind !== "set") {
    return null;
  }

  const value = presses.at(-1) ?? typing;

  return {
    name: move.control,
    onMove: (next) => {
      if (!isPast && !progress.isDone) {
        play.type(String(next));
      }
    },
    value: value === "" ? null : Number(value),
  };
}

/** On a phone the answers leave with the question, so one the app gave is named. */
function GivenAnswer({ move }: { move: GuideTurn["move"] }) {
  const format = useFormatNumber();
  const right = move.kind === "pick" && move.options.find(({ isCorrect }) => isCorrect);

  if (!right && move.kind !== "type") {
    return null;
  }

  return (
    <VerdictBarReason className="font-semibold lg:hidden">
      {move.kind === "type" && format(move.accepts.value, { unit: move.unit ?? undefined })}
      {right && (move.isCode ? <code>{right.text}</code> : <LessonRichText text={right.text} />)}
    </VerdictBarReason>
  );
}

function Verdict({ play }: { play: GuidePlay }) {
  const { isDone, line, missed } = play.progress;
  const right = play.shown ? ("guess" as const) : ("correct" as const);

  return (
    <VerdictBar tone={getTone(play)}>
      <VerdictBarHeader>
        <VerdictBarVerdict verdict={isDone && !missed ? right : "incorrect"} />
      </VerdictBarHeader>
      {play.shown && <GivenAnswer move={play.turn.move} />}
      {line && (
        <VerdictBarReason>
          <LessonRichText text={line} />
        </VerdictBarReason>
      )}
    </VerdictBar>
  );
}

function getTone({ progress, shown }: GuidePlay) {
  if (progress.missed) {
    return "wrong" as const;
  }

  return shown ? ("neutral" as const) : ("right" as const);
}

function ShowMe({ className, onPress }: { className?: string; onPress: () => void }) {
  const t = useExtracted();

  return (
    <Button
      className={cn("bg-background animate-in fade-in motion-reduce:animate-none", className)}
      data-slot="guide-show-me"
      onClick={onPress}
      variant="outline"
    >
      {t({
        description:
          "Button that appears when the learner is stuck in a lesson's practice: the app does this step for them.",
        message: "Show me",
      })}
    </Button>
  );
}

const PRESS_ICON = { continue: null, listen: <Volume2Icon />, run: <PlayIcon /> } as const;

function Forward({ isBusy, play }: { isBusy: boolean; play: GuidePlay }) {
  const t = useExtracted();
  const { progress, turn } = play;
  const press = turn.move.kind === "look" && !progress.isDone ? turn.move.press : "continue";

  const labels = {
    continue: t("Continue"),
    listen: t({
      description: "Button in a lesson's practice: plays the sound the screen is about.",
      message: "Listen",
    }),
    run: t({
      description: "Button in a lesson's practice: runs the program on the screen.",
      message: "Run",
    }),
  };

  return (
    <EnterButton
      busy={isBusy}
      disabled={press === "continue" && !progress.isDone}
      id={LESSON_PRIMARY_ID}
      onClick={() => {
        if (press === "continue") {
          play.next();
          focusLessonAfterTurn();
        } else {
          play.press(press);
        }
      }}
    >
      {PRESS_ICON[press]}
      <TaskActionLabel>{labels[press]}</TaskActionLabel>
    </EnterButton>
  );
}

/** With nothing drawn, the words are the whole screen, so they're set as large as a drawing's own. */
function Told({ isAlone, text }: { isAlone: boolean; text: string }) {
  return isAlone ? (
    <p className="text-2xl leading-snug font-medium text-pretty">
      <LessonRichText text={text} />
    </p>
  ) : (
    <LessonBody>{text}</LessonBody>
  );
}

/** The words over the drawing: what's told, and what's asked when the drawing itself answers it. */
function TurnWords({ id, opens, turn }: { id: string; opens: boolean; turn: GuideTurn }) {
  const t = useExtracted();
  const asksOnTop = turn.ask !== null && !ASKS_IN_BAR.has(turn.move.kind);
  const isAlone = turn.scene.length === 0 && turn.move.kind === "look";

  if (!turn.tell && !asksOnTop) {
    return (
      <p hidden id={id}>
        {turn.ask}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3" id={id}>
      {opens && (
        <Eyebrow>
          {t({
            description: "Chip over the first screen of a lesson's practice.",
            message: "In practice",
          })}
        </Eyebrow>
      )}
      {turn.tell && <Told isAlone={isAlone} text={turn.tell} />}
      {asksOnTop && <QuestionTitle text={turn.ask ?? ""} />}
    </div>
  );
}

type Turn = { canShow: boolean; isNudged: boolean; isWaiting: boolean; play: GuidePlay };

/** On a phone the answers sit in the bar, and what comes next takes their place. */
function TurnBar({
  canShow,
  isBusy,
  isNudged,
  isWaiting,
  play,
  saveError,
}: Turn & { isBusy: boolean; saveError: React.ReactNode }) {
  const { isPast, progress, turn } = play;
  const isAnswered = progress.isDone && !UNJUDGED.has(turn.move.kind);
  const isJudged = progress.missed || isAnswered;

  return (
    <TaskActionBar
      arrives={!isPast}
      band={isJudged && <Verdict play={play} />}
      tone={isJudged ? getTone(play) : undefined}
    >
      {canShow && (
        <div className="absolute inset-e-0 bottom-full px-(--page-gutter) pb-4 lg:hidden">
          <ShowMe onPress={play.showMe} />
        </div>
      )}
      {isWaiting && ASKS_IN_BAR.has(turn.move.kind) && (
        <GuideAnswer className="w-full lg:hidden" isNudged={isNudged} play={play} />
      )}
      {saveError}
      <div className={cn("w-full", isWaiting && "max-lg:hidden")}>
        <LessonStepActions backEnabled={play.canGoBack} onBack={play.back} secondary={null}>
          <Forward isBusy={isBusy} play={play} />
        </LessonStepActions>
      </div>
    </TaskActionBar>
  );
}

export function GuideScreen({
  freeWork,
  isBusy,
  play,
  saveError = null,
  step,
}: {
  freeWork: FreeWork;
  isBusy: boolean;
  play: GuidePlay;
  /** Says the finished practice didn't go through, over the bar's buttons. */
  saveError?: React.ReactNode;
  step: GuidedStep;
}) {
  const labelId = useId();
  const { isPast, presses, progress, turn, typing } = play;
  const isWaiting = !isPast && !progress.isDone && turn.move.kind !== "look";
  const since = `${turn.id}:${presses.length}:${typing}`;
  const help = useIdleHelp({ help: step.guide.help, isWaiting, since });
  const isNudged = help !== "none";
  const canShow = help === "show";
  const taps = useTaps(play, isNudged);
  const control = useControl(play);
  const drawn = turn.scene.length;

  const drawing = {
    content: step.content,
    control,
    free: turn.move.kind === "tool" ? freeWork : null,
    labelId,
    picture: <LessonStepPicture asks hero={!ASKS_IN_BAR.has(turn.move.kind)} step={step} />,
    taps,
  };

  return (
    <>
      <div className="flex flex-1 flex-col" data-slot="lesson-screen">
        <InteractiveStepLayout className="gap-5">
          <TurnWords
            id={labelId}
            opens={play.index === 0 && turn.move.kind === "look"}
            turn={turn}
          />

          <GuideScene
            {...drawing}
            later={laterScenes(turn)}
            scene={progress.scene.slice(0, drawn)}
          />

          {ASKS_IN_BAR.has(turn.move.kind) && (
            <GuideAnswer className="max-lg:hidden" isNudged={isNudged} play={play} />
          )}
          {canShow && <ShowMe className="self-start max-lg:hidden" onPress={play.showMe} />}
          {/* Under the answers, so they hold still when a press adds to the drawing. */}
          <GuideScene
            {...drawing}
            className="animate-in fade-in -mt-2 motion-reduce:animate-none lg:mt-0"
            scene={progress.scene.slice(drawn)}
          />
          {step.content.template === "keyboardFretboard" && <KeyboardSound play={play} />}
        </InteractiveStepLayout>
      </div>

      <TurnBar
        canShow={canShow}
        isBusy={isBusy}
        isNudged={isNudged}
        isWaiting={isWaiting}
        play={play}
        saveError={saveError}
      />
    </>
  );
}
