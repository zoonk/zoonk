"use client";

import { type RoomBoard } from "@zoonk/core/schools/room/board";
import { ItemPicture } from "@zoonk/learn/questions/item-picture";
import { ItemLine, ItemStem, ItemText } from "@zoonk/learn/questions/item-text";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { BoardText } from "@zoonk/print/board-text";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import dynamic from "next/dynamic";
import { ClassGoalLine } from "../goal/class-goal-line";
import { RaceTrack } from "./race-track";
import { useChoices } from "./use-choices";

/** The lesson player comes only with a lesson, so asking a class with no signal doesn't need it. */
const FitScreen = dynamic(() => import("./fit-screen").then((module) => module.FitScreen));

/** Letters a back row reads: the longer the question, the smaller, and never under what nine meters needs. */
const LONG = 150;
const MEDIUM = 70;
/** Four of these fit side by side. */
const SHORT_CHOICE = 18;

function getStemClass(length: number): string {
  if (length > LONG) {
    return "text-[3cqw] leading-[1.25]";
  }

  return length > MEDIUM ? "text-[3.7cqw] leading-[1.18]" : "text-[4.6cqw] leading-[1.12]";
}

function BoardChoices({ board, isRow }: { board: RoomBoard; isRow: boolean }) {
  const t = useExtracted();
  const choices = useChoices(board.question);
  const { answer, question } = board;
  const most = Math.max(1, ...(answer?.bars ?? []));
  // Nobody was counted, so there's nothing to compare.
  const isCounted = answer?.bars?.some((one) => one > 0) ?? false;

  return (
    <ol
      className={cn(
        "grid gap-[1.6cqw]",
        isRow && "auto-cols-fr grid-flow-col",
        !isRow && choices.length > 2 && "grid-cols-2",
      )}
    >
      {choices.map(({ letter, text }, index) => {
        const isRight = answer?.right === index;
        const count = isCounted ? answer?.bars?.[index] : undefined;

        return (
          <li
            className={cn(
              "bg-muted/60 relative flex min-w-0 flex-col gap-[0.8cqw] rounded-[1.6cqw] px-[2cqw] py-[1.6cqw]",
              answer && !isRight && "opacity-55",
              isRight && "bg-success/12 ring-success ring-[0.35cqw]",
            )}
            data-right={isRight || undefined}
            key={letter}
          >
            <span className="flex items-center justify-between text-[2.9cqw] leading-none font-semibold">
              {letter}
              {isRight && (
                <CheckIcon
                  aria-label={t("Right")}
                  className="text-success size-[3cqw]"
                  role="img"
                />
              )}
            </span>
            <span className="text-[3cqw] leading-[1.2] font-medium text-balance wrap-anywhere">
              <ItemLine locale={question?.language} text={text} />
            </span>
            {count !== undefined && (
              <span className="mt-auto flex items-center gap-[1cqw] pt-[0.6cqw] text-[2.4cqw] leading-none font-semibold tabular-nums">
                <span className="bg-foreground/10 h-[0.9cqw] flex-1 overflow-hidden rounded-full">
                  <span
                    className={cn(
                      "block h-full rounded-full",
                      isRight ? "bg-success" : "bg-foreground/45",
                    )}
                    style={{ width: `${(count / most) * 100}%` }}
                  />
                </span>
                {count}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function BoardQuestion({ board }: { board: RoomBoard }) {
  const { question } = board;

  if (!question) {
    return null;
  }

  const { context, image, isTrueFalse, language, options, question: stem, visual } = question;
  const hasPicture = Boolean(image ?? visual);

  const isRow =
    !hasPicture && (isTrueFalse || (options ?? []).every((text) => text.length <= SHORT_CHOICE));

  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 content-center gap-[3cqw]",
        hasPicture && "grid-cols-2 items-center",
      )}
      dir="auto"
      lang={language}
    >
      <div className="flex min-w-0 flex-col gap-[1.4cqw]">
        {context && (
          <ItemText className="text-[2.7cqw] leading-[1.3]" locale={language} text={context} />
        )}
        <div
          className={cn(
            "font-semibold tracking-tight text-balance wrap-anywhere",
            getStemClass(stem.length + (context?.length ?? 0) / 2),
          )}
        >
          <ItemStem heading="h1" locale={language} text={stem} />
        </div>
        {hasPicture && <BoardChoices board={board} isRow={false} />}
      </div>
      {hasPicture ? (
        <div className="[--picture-max-h:56cqh]">
          {image && <ItemPicture image={image} />}
          <LessonVisual visual={visual} />
        </div>
      ) : (
        <BoardChoices board={board} isRow={isRow} />
      )}
    </div>
  );
}

/** A step of the class: its question as large as the room needs, and what's written on the board under it. */
function BoardStep({
  step: { board, language, say, title },
}: {
  step: NonNullable<RoomBoard["step"]>;
}) {
  const asked = say ?? title;

  return (
    <div
      className="grid min-h-0 flex-1 content-center gap-[3cqw] overflow-hidden"
      dir="auto"
      lang={language}
    >
      <h1
        className={cn(
          "font-semibold tracking-tight text-balance wrap-anywhere",
          getStemClass(asked.length),
        )}
      >
        {asked}
      </h1>
      {board && (
        <div className="bg-muted/60 rounded-[1.6cqw] p-[2.4cqw] text-[2.8cqw] leading-[1.35]">
          <BoardText text={board} />
        </div>
      )}
    </div>
  );
}

/** How many have answered, which says nothing about who or what. */
function BoardCount({ answered, of }: Pick<RoomBoard, "answered" | "of">) {
  return (
    <div className="flex min-w-0 items-center gap-[1.4cqw] text-[2.6cqw] leading-none tabular-nums">
      <span className="font-semibold">{answered}</span>
      <Meter className="h-[0.9cqw] w-[24cqw]">
        <MeterFill share={answered / Math.max(of, 1)} />
      </Meter>
      <span className="text-muted-foreground">{of}</span>
    </div>
  );
}

function BoardSteps({ at, length }: Pick<RoomBoard, "at" | "length">) {
  return (
    <span aria-hidden="true" className="flex w-[34cqw] gap-[0.35cqw]">
      {Array.from({ length }, (_, index) => (
        <span
          className={cn(
            "h-[0.55cqw] flex-1 rounded-full",
            index <= at ? "bg-primary" : "bg-foreground/10",
          )}
          key={index}
        />
      ))}
    </span>
  );
}

/**
 * What the whole room sees, sized by the screen it's on: one question, its choices and how many answered. It
 * names nobody and scores nobody.
 */
export function RoomBoardView({
  actions,
  board,
  exit,
}: {
  /** The teacher's, when the board is their own screen. */
  actions?: React.ReactNode;
  board: RoomBoard;
  exit?: React.ReactNode;
}) {
  const {
    answer,
    answered,
    at,
    beat,
    className,
    goal,
    length,
    of,
    question,
    race,
    screen,
    step,
    turn,
  } = board;

  return (
    <div
      className="bg-background text-foreground @container-size flex h-dvh w-full flex-col overflow-hidden"
      data-slot="room-board"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-[2cqw] px-[3cqw] py-[2.2cqw]">
        <header className="flex shrink-0 items-center gap-[1.6cqw]">
          {exit}
          <BoardSteps at={question || screen || step ? at : length} length={length} />
          <span className="text-muted-foreground ms-auto text-[1.8cqw] leading-none">
            {className}
          </span>
        </header>
        <main aria-live="polite" className="flex min-h-0 flex-1 flex-col">
          <BoardQuestion board={board} />
          {screen && <FitScreen beat={beat} lesson={screen} turn={turn} />}
          {step && <BoardStep step={step} />}
          {race && !question && <RaceTrack isOver teams={race.teams} />}
          {goal && !question && <ClassGoalLine className="flex-1" goal={goal} isOnWall />}
        </main>
        <footer className="flex shrink-0 items-end gap-[3cqw]">
          {race && question ? (
            <RaceTrack className="flex-1" teams={race.teams} />
          ) : (
            question && !answer && <BoardCount answered={answered} of={of} />
          )}
          {actions && <div className="ms-auto flex shrink-0 gap-2">{actions}</div>}
        </footer>
      </div>
    </div>
  );
}
