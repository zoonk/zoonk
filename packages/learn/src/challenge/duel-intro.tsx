"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { useCelebration } from "@zoonk/ui/hooks/use-celebration";
import { playSound } from "@zoonk/ui/lib/sounds";
import { BrainIcon, ListChecksIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useEffect, useState } from "react";
import { SheetHeader } from "../_components/sheet-header";
import { Stage, StageKicker, StageLabel, StageObject, StageTitle } from "../_components/stage";
import { TaskHeaderMenu } from "../_components/task-header";
import { getShieldCracks } from "../checkpoints/duel-ending";
import { TricksterArt } from "../checkpoints/trickster-art";
import { TricksterShieldPlates, TricksterShieldRings } from "../checkpoints/trickster-shield";
import { TaskStudyBlockSkipItem, useStudyBlockSkip } from "../session/study-block-skip-menu";
import { type TaskFrameAside } from "../shell/task-frame";
import { useChallengeScreen } from "./challenge-context";
import { TopicRows, useTopicsTitle } from "./challenge-topics";

/** His theme plays once, for the press that opened a fight the learner can start. */
function useThemeSound(soundsEnabled: boolean) {
  const { challenge } = useChallengeScreen();
  const arrives = useCelebration();
  const startable = challenge.status === "ready" && challenge.waitReason === null;

  useEffect(() => {
    if (arrives && startable) {
      playSound("theme", { silent: !soundsEnabled });
    }
  }, [arrives, soundsEnabled, startable]);
}

function Him() {
  const { challenge } = useChallengeScreen();
  const { passMark, result, status } = challenge;

  if (status === "done") {
    return <TricksterArt size="stage" cracks={2} outcome="won" />;
  }

  if (status === "tried" && result && passMark) {
    return (
      <TricksterArt
        size="stage"
        cracks={getShieldCracks({ broken: result.correct, segments: passMark })}
        outcome="lost"
      />
    );
  }

  return <TricksterArt size="stage" reaction={{ act: "sly" }} />;
}

/** Names both rows the meter draws: the plates to break and the misses that lose, never the question total. */
function useWinLine() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();

  return ({ chances, passMark }: { chances: number; passMark: number }) =>
    challenge.recordings
      ? t({
          description:
            "Under a duel's meter of shield plates and miss rings, before it starts: how many right answers win and how many wrong answers lose, against the Trickster. The questions are recordings to listen to.",
          message:
            "{count, plural, one {# right to win} other {# right to win}}, {misses, plural, one {# miss loses} other {# misses lose}}, on recordings",
          values: { count: passMark, misses: chances },
        })
      : t({
          description:
            "Under a duel's meter of shield plates and miss rings, before it starts: how many right answers win and how many wrong answers lose, against the Trickster.",
          message:
            "{count, plural, one {# right to win} other {# right to win}}, {misses, plural, one {# miss loses} other {# misses lose}}",
          values: { count: passMark, misses: chances },
        });
}

function Shield() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const winLine = useWinLine();
  const { passMark, questions, result, status } = challenge;

  if (!passMark || !questions) {
    return null;
  }

  const won = status === "done";
  const lost = status === "tried" ? (result?.correct ?? 0) : 0;
  const landed = won ? passMark : lost;
  const chances = questions - passMark + 1;
  const missed = result ? Math.min(result.total - result.correct, chances) : 0;

  return (
    <div className="flex w-full max-w-72 flex-col gap-2" data-slot="duel-intro-shield">
      <div className="flex items-center gap-3">
        <TricksterShieldPlates
          aria-hidden={landed === 0}
          broken={landed}
          className="flex-1"
          segments={passMark}
          size="band"
        />
        <TricksterShieldRings
          aria-hidden={missed === 0}
          chances={chances}
          misses={missed}
          size="band"
        />
      </div>

      <p className="text-muted-foreground text-sm tabular-nums">
        {won && result
          ? t(
              "{correct, plural, =0 {# of {total} right} one {# of {total} right} other {# of {total} right}}",
              { correct: result.correct, total: String(result.total) },
            )
          : winLine({ chances, passMark })}
      </p>
    </div>
  );
}

function Prize() {
  const t = useExtracted();
  const format = useFormatter();
  const { challenge } = useChallengeScreen();
  const points = challenge.reward.brainPower;

  if (challenge.status === "done" || points <= 0) {
    return null;
  }

  return (
    <StageLabel
      className="mt-0 self-center text-2xl leading-8 lg:mt-0 lg:text-3xl [&_svg]:size-6 lg:[&_svg]:size-7"
      tone="brain"
    >
      <BrainIcon aria-hidden="true" />
      <span className="sr-only">{t("Brain Power")}</span>
      {t("+{points}", { points: format.number(points) })}
    </StageLabel>
  );
}

/** A weekly bout and a phase's fight are one screen, told apart by the plates and the prize. */
export function DuelIntro({ soundsEnabled }: { soundsEnabled: boolean }) {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const won = challenge.status === "done";
  useThemeSound(soundsEnabled);

  return (
    <Stage data-duel-intro={challenge.status}>
      <StageObject>
        <Him />
      </StageObject>

      {challenge.rematch && !won && (
        <StageKicker className="justify-center">{t("Rematch")}</StageKicker>
      )}

      <StageTitle>{won ? t("You beat the Trickster!") : t("Beat the Trickster")}</StageTitle>

      <div
        className="row-start-5 mt-8 flex w-full flex-col items-center gap-6 self-start [@media(height<36em)]:mt-4 [@media(height<36em)]:gap-3"
        data-slot="duel-intro-count"
      >
        <Shield />
        <Prize />
      </div>
    </Stage>
  );
}

export function useDuelIntroAside(): TaskFrameAside | null {
  const title = useTopicsTitle();

  return title ? { children: <TopicRows />, label: title, title } : null;
}

export function DuelIntroMenu() {
  const title = useTopicsTitle();
  const [open, setOpen] = useState(false);
  const skip = useStudyBlockSkip();

  if (!title && !skip) {
    return null;
  }

  return (
    <div className={skip ? undefined : "with-aside:hidden"}>
      <TaskHeaderMenu>
        {title && (
          <DropdownMenuItem
            aria-haspopup="dialog"
            className="with-aside:hidden"
            onClick={() => setOpen(true)}
          >
            <ListChecksIcon aria-hidden="true" />
            {title}
          </DropdownMenuItem>
        )}
        <TaskStudyBlockSkipItem />
      </TaskHeaderMenu>

      {title && (
        <Drawer onOpenChange={setOpen} open={open}>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>{title}</DrawerTitle>
            </SheetHeader>

            <DrawerContent className="pt-2">
              <TopicRows />
            </DrawerContent>
          </DrawerPopup>
        </Drawer>
      )}
    </div>
  );
}
