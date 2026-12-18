"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ArrowDownUpIcon,
  CloudOffIcon,
  ImageIcon,
  MicOffIcon,
  PenOffIcon,
  RotateCcwIcon,
  ZapIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayerContentFrame } from "../components/step-layouts";
import { focusLessonAfterTurn } from "./_utils/lesson-focus";
import { useLessonPlayer } from "./lesson-player-context";

/** What a verdict ends here keeps its room, so the question under it doesn't move when one arrives. */
function NoticeLine({
  action,
  children,
  icon,
  isAnswered = false,
}: {
  action?: React.ReactNode;
  children: React.ReactNode;
  icon: React.ReactNode;
  isAnswered?: boolean;
}) {
  return (
    <PlayerContentFrame
      className={cn("flex items-center justify-between gap-3 pt-4", isAnswered && "invisible")}
    >
      <p className="text-muted-foreground flex items-start gap-2 text-sm" role="status">
        <LineMarker>{icon}</LineMarker>
        {children}
      </p>
      {action}
    </PlayerContentFrame>
  );
}

function TurnBackOnButton() {
  const t = useExtracted();
  const { actions, state } = useLessonPlayer();

  if (!state.skipRestore) {
    return null;
  }

  return (
    <Button
      className="disabled:invisible"
      disabled={state.phase !== "playing"}
      edge="end"
      onClick={() => {
        actions.restoreSkipped();
        focusLessonAfterTurn();
      }}
      size="sm"
      variant="ghost"
    >
      {t("Turn back on")}
    </Button>
  );
}

/** The app changed the goal's order; "Change" plays this lesson the other way and keeps that pick. */
function OrderNotice({ order }: { order: "explainFirst" | "tryFirst" }) {
  const t = useExtracted();
  const { actions } = useLessonPlayer();

  return (
    <NoticeLine
      action={
        <Button
          edge="end"
          onClick={() => {
            actions.switchOrder({ keep: true });
            focusLessonAfterTurn();
          }}
          size="sm"
          variant="ghost"
        >
          {t({
            description:
              "Button beside the line saying lessons now start differently: plays this lesson the other way and keeps that choice for the course.",
            message: "Change",
          })}
        </Button>
      }
      icon={<ArrowDownUpIcon aria-hidden="true" className="size-4" />}
    >
      {order === "tryFirst"
        ? t({
            description:
              "Shown once, on the first screen of a lesson, after the app changed the course's lessons to put the situation (something to decide or try) before its explanation, because the learner kept choosing that.",
            message: "Lessons now start with situations, since you often try them first.",
          })
        : t({
            description:
              "Shown once, on the first screen of a lesson, after the app changed the course's lessons to put the explanation before the situation, because the learner kept choosing that.",
            message: "Lessons now start with explanations, since you often read them first.",
          })}
    </NoticeLine>
  );
}

export function LessonNotice() {
  const t = useExtracted();
  const { screen, state } = useLessonPlayer();
  const space = useSentenceSpace();

  if (screen.step && state.refusedSteps.includes(screen.step.id) && !state.notice) {
    return (
      <NoticeLine icon={<CloudOffIcon aria-hidden="true" className="size-4" />}>
        <span>
          {t("An answer wasn’t saved.")}
          {space}
          {t("This question comes back at the end of the lesson")}
        </span>
      </NoticeLine>
    );
  }

  if (screen.quickCheck) {
    return (
      <PlayerContentFrame className="pt-4">
        <Eyebrow icon={<ZapIcon aria-hidden="true" />}>
          {t("Quick check · {current} of {total}", {
            current: String(screen.quickCheck.current + 1),
            total: String(screen.quickCheck.total),
          })}
        </Eyebrow>
      </PlayerContentFrame>
    );
  }

  if (screen.secondTry) {
    return (
      <PlayerContentFrame className="pt-4">
        <Eyebrow icon={<RotateCcwIcon aria-hidden="true" />}>
          {t({
            description:
              "Chip over a lesson question the learner missed earlier, now asked again at the lesson's end.",
            message: "Again",
          })}
        </Eyebrow>
      </PlayerContentFrame>
    );
  }

  const isAnswered = state.phase === "feedback";

  if (screen.orderNotice && !state.notice) {
    return <OrderNotice order={screen.orderNotice} />;
  }

  switch (state.notice) {
    case "answerNotSaved":
      return (
        <NoticeLine
          icon={<CloudOffIcon aria-hidden="true" className="size-4" />}
          isAnswered={isAnswered}
        >
          {t("Your answer here didn’t save. Answer it again to finish the lesson.")}
        </NoticeLine>
      );
    case "pictureReady":
      return (
        <NoticeLine
          icon={<ImageIcon aria-hidden="true" className="size-4" />}
          isAnswered={isAnswered}
        >
          {t("This question was waiting for its picture. Answer it to finish the lesson.")}
        </NoticeLine>
      );
    case "speakingSkipped":
    case "writingSkipped": {
      const Icon = state.notice === "writingSkipped" ? PenOffIcon : MicOffIcon;

      return (
        <NoticeLine
          action={<TurnBackOnButton />}
          icon={<Icon aria-hidden="true" className="size-4" />}
        >
          {state.notice === "writingSkipped"
            ? t("Writing is off for today.")
            : t({
                description:
                  'Shown after the learner chose "I can\'t talk now": the lesson\'s questions answered out loud are off until tomorrow. Word it like its twin "Writing is off for today." (shown after "Can\'t write now"), naming the spoken questions the way that line names the written ones.',
                message: "Speaking is off for today.",
              })}
        </NoticeLine>
      );
    }
    case null:
      return null;
    default:
      return state.notice satisfies never;
  }
}
