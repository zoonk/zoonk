"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { type DecidedPoint, TOP_LEVEL } from "@zoonk/core/schools/writing/writing-points";
import { type WritingToCheck } from "@zoonk/core/schools/writing/writing-to-check";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TASK_BACK_ACTION_CLASS, TaskActions } from "@zoonk/learn/_components/task-layout";
import { Button } from "@zoonk/ui/components/button";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { ChevronLeftIcon, EyeIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { CheckFrame, type CheckProps, WordsBack } from "../work/check-frame";
import { HandedIn } from "../work/check-hand-in";
import { PointStep } from "./point-step";
import { PointsSoFar } from "./points-so-far";
import { ReadText } from "./read-text";

type Rubric = ToCheck["rubric"];

const isWaiting = ({ level }: DecidedPoint) => level === null;

/** The first point that waits for its teacher, but for one they're about to answer. Past them all when none does. */
function findLeft(points: readonly DecidedPoint[], answered?: number): number {
  const left = points.findIndex((point, index) => index !== answered && isWaiting(point));
  return left === -1 ? points.length : left;
}

/** Where a passage came from, or that nobody dared to suggest one. */
function FirstReadNote({ firstRead }: Pick<WritingToCheck, "firstRead">) {
  const t = useExtracted();

  if (firstRead === "none") {
    return null;
  }

  const [Icon, words] =
    firstRead === "ready"
      ? ([
          SparklesIcon,
          t({
            description:
              "Under the passages and words AI suggested about a student's text. It can be wrong, and only the teacher grades.",
            message: "Suggested by AI. You grade.",
          }),
        ] as const)
      : ([
          EyeIcon,
          t({
            description: "AI couldn't judge a student's text well enough to suggest anything.",
            message: "Read this one yourself",
          }),
        ] as const);

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {words}
    </p>
  );
}

/**
 * A text judged one point at a time, then what to say to whoever wrote it. A step picked goes on by itself, so four
 * points are four taps or four keys, and every point is one press back.
 */
export function CheckText({
  rubric,
  timeZone,
  writing,
  ...shown
}: CheckProps & { rubric: Rubric; timeZone: string; writing: WritingToCheck }) {
  const t = useExtracted();
  const { item, queue } = shown;
  const { points } = queue.draft;
  // Past the last point are the words back.
  const [at, setAt] = useState(() => findLeft(points));
  const [isAsking, setIsAsking] = useState(false);
  const point = points[at];
  const row = rubric.find(({ id }) => id === point?.id);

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

  const grade = (level: number | null) => {
    if (point) {
      change(point.id, { level });

      if (level !== null) {
        // One left out comes back alone, and the words after it.
        setAt(isAsking ? findLeft(points, at) : at + 1);
      }
    }
  };

  const say = (again: boolean) => {
    const left = findLeft(points);

    // A text is graded on every point, or only written about.
    if (left < points.length && points.some((one) => !isWaiting(one))) {
      setIsAsking(true);
      setAt(left);
      return;
    }

    queue.say(again);
  };

  useNumberKeys({
    count: TOP_LEVEL,
    enabled: row !== undefined,
    // The keys go from the most to the least, as the steps are drawn.
    onPick: (index) => grade(TOP_LEVEL - index),
  });

  return (
    <CheckFrame
      {...shown}
      footer={
        <TaskActions
          back={
            points.length > 0 &&
            at > 0 && (
              <Button
                aria-label={t({
                  description: "Goes back to the point before this one.",
                  message: "Back",
                })}
                className={TASK_BACK_ACTION_CLASS}
                icon={<ChevronLeftIcon aria-hidden="true" className="rtl:rotate-180" />}
                onClick={() => setAt(at - 1)}
                size="icon-lg"
                variant="outline"
              />
            )
          }
        >
          <Button onClick={() => say(true)} size="xl" variant="outline">
            {t("Another try")}
          </Button>
          {point ? (
            <EnterButton onClick={() => setAt(at + 1)}>
              {t({
                description: "[navigation-action] Goes on to the next point.",
                message: "Next",
              })}
            </EnterButton>
          ) : (
            <EnterButton onClick={() => say(false)}>
              {t({
                description:
                  "[button] Sends a teacher's words about a text to the student who wrote it.",
                message: "Send to {name}",
                values: { name: item.name.short },
              })}
            </EnterButton>
          )}
        </TaskActions>
      }
      side={
        <div className="flex flex-col gap-5">
          {point && row ? (
            <PointStep
              isMissing={isAsking && isWaiting(point)}
              key={point.id}
              onGrade={grade}
              onReason={(reason) => change(point.id, { reason })}
              place={{ at, of: points.length }}
              point={point}
              row={row}
            />
          ) : (
            <>
              <PointsSoFar onOpen={setAt} points={points} rubric={rubric} />
              <WordsBack item={item} queue={queue} />
            </>
          )}
          {(at === 0 || !point) && <FirstReadNote firstRead={writing.firstRead} />}
        </div>
      }
      work={
        <ReadText
          files={<HandedIn item={item} />}
          onOpen={(id) => setAt(points.findIndex((one) => one.id === id))}
          onSelect={point && ((span) => change(point.id, { span }))}
          openId={point?.id ?? null}
          points={points}
          rubric={rubric}
          text={item.text}
          timeZone={timeZone}
          writing={writing}
        />
      }
    />
  );
}
