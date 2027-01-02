"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint, TOP_LEVEL } from "@zoonk/core/schools/writing/writing-points";
import { type WritingToCheck } from "@zoonk/core/schools/writing/writing-to-check";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskHeaderMenu, type TaskSegment } from "@zoonk/learn/_components/task-header";
import { TASK_BACK_ACTION_CLASS, TaskActions } from "@zoonk/learn/_components/task-layout";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { ChevronLeftIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { CheckEnd, CheckFrame, type CheckProps, WordsBack } from "../work/check-frame";
import { HandedIn } from "../work/check-hand-in";
import { PointStep } from "./point-step";
import { PointsSoFar } from "./points-so-far";
import { ReadText } from "./read-text";
import { SuggestedByAi } from "./suggested-by-ai";

type Rubric = ToCheck["rubric"];

const isWaiting = ({ level }: DecidedPoint) => level === null;

/** The first point that waits for its teacher. Past them all when none does. */
function findLeft(points: readonly DecidedPoint[]): number {
  const left = points.findIndex((point) => isWaiting(point));
  return left === -1 ? points.length : left;
}

/**
 * What goes with "another try". A text is graded on every point or on none, so before the last one only the reasons
 * their teacher got to go with it, and never one they haven't seen.
 */
function toPointsForAnother(points: readonly DecidedPoint[]): DecidedPoint[] {
  return findLeft(points) === points.length
    ? [...points]
    : points.filter((point) => !isWaiting(point)).map((point) => ({ ...point, level: null }));
}

/** Whether words are still what AI wrote, on a text nobody decided about yet. */
function findSuggested({
  reply,
  writing: { firstRead, note, points },
}: {
  reply: string;
  writing: WritingToCheck;
}) {
  const isOpen = firstRead === "ready" && !reply && points.every((point) => isWaiting(point));

  return {
    isNote: (words: string) => isOpen && words !== "" && words === note,
    isPassage: ({ id, span }: DecidedPoint) =>
      isOpen &&
      span !== null &&
      points.some(
        (point) =>
          point.id === id && point.span?.start === span.start && point.span.end === span.end,
      ),
    isReason: ({ id, reason }: DecidedPoint) =>
      isOpen && reason !== "" && points.some((point) => point.id === id && point.reason === reason),
  };
}

/** One for each point: picked, on the screen, or still to come. */
function toSegments({ at, points }: { at: number; points: readonly DecidedPoint[] }) {
  return points.map((point, index): TaskSegment => {
    if (index === at) {
      return "current";
    }

    return isWaiting(point) ? "ahead" : "done";
  });
}

/**
 * A text judged one point at a time, first how much of it is there and then why, and last what to say to whoever
 * wrote it. Nothing goes on by itself, and no point is passed without a word from its teacher.
 */
export function CheckText({
  rubric,
  timeZone,
  writing,
  ...shown
}: CheckProps & { rubric: Rubric; timeZone: string; writing: WritingToCheck }) {
  const t = useExtracted();
  const { item, queue } = shown;
  const { points, words } = queue.draft;
  // Past the last point are the words back.
  const [at, setAt] = useState(() => findLeft(points));
  // They want another try before going through every point.
  const [isAgain, setIsAgain] = useState(false);
  const point = isAgain ? undefined : points[at];
  const row = rubric.find(({ id }) => id === point?.id);
  const suggested = findSuggested({ reply: item.reply, writing });

  // On a long text, the passage a point is about comes into sight with it.
  useEffect(() => {
    if (point) {
      document
        .querySelector(`[data-mark="${point.id}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [point]);

  const change = (id: string, next: Partial<DecidedPoint>) =>
    queue.change({ points: points.map((one) => (one.id === id ? { ...one, ...next } : one)) });

  const grade = (level: number) => point && change(point.id, { level });

  useNumberKeys({
    count: TOP_LEVEL,
    enabled: row !== undefined,
    // The keys go from the most to the least, as the steps are drawn.
    onPick: (index) => grade(TOP_LEVEL - index),
  });

  const askAgain = t({
    description: "[button] A teacher asks a student to write a text once more.",
    message: "Ask {name} for another try",
    values: { name: item.name.short },
  });

  return (
    <CheckFrame
      {...shown}
      footer={
        <TaskActions
          back={
            (isAgain || at > 0) &&
            points.length > 0 && (
              <Button
                aria-label={t({
                  description: "Goes back to the point before this one.",
                  message: "Back",
                })}
                className={TASK_BACK_ACTION_CLASS}
                icon={<ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />}
                onClick={() => (isAgain ? setIsAgain(false) : setAt(at - 1))}
                size="icon-lg"
                variant="outline"
              />
            )
          }
        >
          {point && (
            <EnterButton disabled={isWaiting(point)} onClick={() => setAt(findLeft(points))}>
              {t({
                description: "[navigation-action] Goes on to the next point.",
                message: "Next",
              })}
            </EnterButton>
          )}
          {isAgain && (
            <EnterButton onClick={() => queue.say(true, toPointsForAnother(points))}>
              {askAgain}
            </EnterButton>
          )}
          {!point && !isAgain && (
            <CheckEnd queue={queue}>
              {t({
                description:
                  "[to-student] On a button. Sends a teacher's words about a text to the student who wrote it.",
                message: "Send to {name}",
                values: { name: item.name.short },
              })}
            </CheckEnd>
          )}
        </TaskActions>
      }
      menu={
        point && (
          <TaskHeaderMenu>
            <DropdownMenuItem onClick={() => setIsAgain(true)}>
              <RotateCcwIcon aria-hidden="true" />
              {askAgain}
            </DropdownMenuItem>
          </TaskHeaderMenu>
        )
      }
      progress={
        points.length > 1 && !isAgain
          ? {
              label: t({
                description: "How many of the things a text is read for were gone through.",
                message: "Points checked",
              }),
              segments: toSegments({ at, points }),
              value: (points.filter((one) => !isWaiting(one)).length / points.length) * 100,
            }
          : undefined
      }
      side={
        point && row ? (
          <PointStep
            isPassageByAi={suggested.isPassage(point)}
            isReasonByAi={suggested.isReason(point)}
            key={point.id}
            onGrade={grade}
            onReason={(reason) => change(point.id, { reason })}
            point={point}
            row={row}
          />
        ) : (
          <div className="flex flex-col gap-5">
            {!isAgain && <PointsSoFar onOpen={setAt} points={points} rubric={rubric} />}
            <div className="flex flex-col items-start gap-2">
              <WordsBack item={item} queue={queue} />
              {suggested.isNote(words) && <SuggestedByAi />}
            </div>
          </div>
        )
      }
      work={
        <ReadText
          files={<HandedIn item={item} />}
          onSelect={point && ((span) => change(point.id, { span }))}
          passage={
            point?.span && row ? { id: point.id, label: row.criterion, span: point.span } : null
          }
          text={item.text}
          timeZone={timeZone}
          writing={writing}
        />
      }
    />
  );
}
