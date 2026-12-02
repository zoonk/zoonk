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
import { TricksterShieldPlates } from "../checkpoints/trickster-shield";
import { TaskStudyBlockSkipItem, useStudyBlockSkip } from "../session/study-block-skip-menu";
import { type TaskFrameAside } from "../shell/task-frame";
import { useChallengeScreen } from "./challenge-context";
import { TopicRows, useTopicsTitle } from "./challenge-topics";

const HIM_CLASS = "size-56 sm:size-56 lg:size-64 [@media(height<36em)]:size-28";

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
    return <TricksterArt className={HIM_CLASS} cracks={2} outcome="won" />;
  }

  if (status === "tried" && result && passMark) {
    return (
      <TricksterArt
        className={HIM_CLASS}
        cracks={getShieldCracks({ broken: result.correct, segments: passMark })}
        outcome="lost"
      />
    );
  }

  return <TricksterArt className={HIM_CLASS} reaction={{ act: "sly" }} />;
}

function useQuestionsLine() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();

  return (count: number) =>
    challenge.recordings
      ? t("{count, plural, one {# question on a recording} other {# questions on recordings}}", {
          count,
        })
      : t("{count, plural, one {# question} other {# questions}}", { count });
}

/**
 * The fight's size, drawn: a plate for each right answer it takes to win, blue where a try already
 * landed one, with the rule and the number of questions under its two ends.
 */
function Shield() {
  const t = useExtracted();
  const { challenge } = useChallengeScreen();
  const questionsLine = useQuestionsLine();
  const { passMark, questions, result, status } = challenge;

  if (!passMark || !questions) {
    return null;
  }

  const won = status === "done";
  const lost = status === "tried" ? (result?.correct ?? 0) : 0;
  const landed = won ? passMark : lost;

  return (
    <div className="flex w-full max-w-72 flex-col gap-2" data-slot="duel-intro-shield">
      <TricksterShieldPlates
        aria-hidden={landed === 0}
        broken={landed}
        segments={passMark}
        size="band"
      />

      <p className="text-muted-foreground flex items-baseline justify-between gap-3 text-sm tabular-nums">
        <span className="whitespace-nowrap">
          {won && result
            ? t(
                "{correct, plural, =0 {# of {total} right} one {# of {total} right} other {# of {total} right}}",
                { correct: result.correct, total: String(result.total) },
              )
            : t("{count, plural, one {# right to win} other {# right to win}}", {
                count: passMark,
              })}
        </span>
        {!won && <span>{questionsLine(questions)}</span>}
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

/**
 * The Trickster's own screen before a fight, on a `Stage`: him, the title, his shield as the plates
 * it takes to break and the prize. A weekly bout and a phase's fight are the same screen, told
 * apart by the plates and the prize.
 */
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

/** What he'll ask sits in the panel beside the screen where there is one. */
export function useDuelIntroAside(): TaskFrameAside | null {
  const title = useTopicsTitle();

  return title ? { children: <TopicRows />, label: title, title } : null;
}

/** On a phone what he'll ask waits behind the header's "…", with the fight's skip. */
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
