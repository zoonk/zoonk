"use client";

import { type PathsFor } from "@/lib/learning-paths";
import { getShowLessonPath } from "@/lib/school-paths";
import { type FoundStop } from "@zoonk/core/schools/paths/path-contract";
import { ListLoadError } from "@zoonk/learn/_components/list-load-error";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type StopQuestions, readStopQuestionsAction } from "./path-actions";
import { StopPicture, useStopKinds } from "./stop-picture";

/** With large letters on a phone the words get the whole width, under the picture, and the button stays over its end. */
const SHOWN_CLASS =
  "flex min-w-0 flex-1 items-center gap-4 py-2.5 @max-[15rem]:flex-wrap @max-[15rem]:gap-y-3";

const OPEN_CLASS = cn(
  SHOWN_CLASS,
  "hover:bg-muted/70 focus-visible:ring-ring/50 -mx-2 rounded-xl px-2 text-start outline-none focus-visible:ring-[3px]",
);

/** How long a lesson takes, how many questions a practice has, or that nobody wrote it yet. */
function useStopLine() {
  const t = useExtracted();
  const kinds = useStopKinds();

  return ({ itemIds, kind, minutes, state }: FoundStop): string => {
    if (state === "making") {
      return t({ description: "A lesson that isn't ready yet.", message: "Being made" });
    }

    if (state === "missing") {
      return t({
        description: "Under an activity nobody has written. {kind} is a lesson or a practice.",
        message: "{kind}, not made yet",
        values: { kind: kinds[kind] },
      });
    }

    return kind === "lesson"
      ? t({
          description: "Under a lesson of a learning path.",
          message: "Lesson, {minutes, number} min",
          values: { minutes: minutes ?? 0 },
        })
      : t({
          description: "[class-exercises] Under the practice about to be given.",
          id: "practiceQuestions",
          message: "Practice, {count, plural, one {# question} other {# questions}}",
          values: { count: itemIds.length },
        });
  };
}

function Questions({ questions }: { questions: StopQuestions }) {
  return (
    <ol className="divide-border/60 flex flex-col divide-y pb-3">
      {questions.map(({ id, options, text }, index) => (
        <li className="flex gap-3 py-3 leading-6" key={id}>
          <span
            aria-hidden="true"
            className="text-muted-foreground w-5 shrink-0 font-mono text-sm leading-6 tabular-nums"
          >
            {index + 1}
          </span>
          <div className="flex min-w-0 flex-col gap-1.5 wrap-anywhere">
            <span>{text}</span>
            {options.length > 0 && (
              <ul className="text-muted-foreground flex flex-col gap-1 text-sm">
                {options.map((option) => (
                  <li key={option}>{option}</li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** What a practice asks, read only once somebody wants to see it. */
function useQuestions({ classSubjectId, stop }: { classSubjectId: string; stop: FoundStop }) {
  const [isOpen, setIsOpen] = useState(false);
  const [questions, setQuestions] = useState<StopQuestions | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [isReading, startReading] = useTransition();

  const read = () =>
    startReading(async () => {
      setHasFailed(false);

      const { data } = await safeAsync(() =>
        readStopQuestionsAction({ classSubjectId, itemIds: stop.itemIds }),
      );

      setQuestions(data ?? null);
      setHasFailed(!data);
    });

  return {
    hasFailed,
    isOpen,
    isReading,
    questions,
    read,
    toggle: () => {
      setIsOpen(!isOpen);

      if (!isOpen && !questions) {
        read();
      }
    },
  };
}

/** One activity of a path: what it is, opened to be seen as a student would, and what can be done with it here. */
export function StopRow({
  action,
  classSubjectId,
  paths,
  stop,
}: {
  /** What it does here: take it out, or add it. */
  action?: React.ReactNode;
  classSubjectId: string;
  /** The page a lesson's end goes back to. */
  paths: PathsFor;
  stop: FoundStop;
}) {
  const sayLine = useStopLine();

  const { hasFailed, isOpen, isReading, questions, read, toggle } = useQuestions({
    classSubjectId,
    stop,
  });

  const shown = (
    <>
      <StopPicture className="size-13" stop={stop} />
      <span className="flex min-w-0 flex-1 flex-col @max-[15rem]:order-last @max-[15rem]:basis-full">
        <span className="leading-5 font-medium wrap-anywhere">{stop.title}</span>
        <span className="text-muted-foreground text-sm">{sayLine(stop)}</span>
      </span>
    </>
  );

  const canOpen = stop.state === "ready";

  return (
    <li className="@container flex flex-col">
      <div className="relative flex items-center gap-3">
        {canOpen && stop.lessonId && (
          <LearnLink
            className={OPEN_CLASS}
            href={getShowLessonPath({
              classId: paths.classId,
              from: { paths },
              lessonId: stop.lessonId,
              subjectId: classSubjectId,
            })}
          >
            {shown}
          </LearnLink>
        )}
        {canOpen && !stop.lessonId && (
          <button aria-expanded={isOpen} className={OPEN_CLASS} onClick={toggle} type="button">
            {shown}
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 transition-transform in-aria-expanded:rotate-90 motion-reduce:transition-none"
            />
          </button>
        )}
        {!canOpen && <div className={SHOWN_CLASS}>{shown}</div>}
        {action && (
          <span className="shrink-0 @max-[15rem]:absolute @max-[15rem]:inset-e-0 @max-[15rem]:top-4">
            {action}
          </span>
        )}
      </div>
      {isOpen && isReading && <Skeleton className="mb-3 h-24 rounded-lg" />}
      {isOpen && !isReading && questions && <Questions questions={questions} />}
      {isOpen && !isReading && hasFailed && <ListLoadError onRetry={read} />}
    </li>
  );
}
