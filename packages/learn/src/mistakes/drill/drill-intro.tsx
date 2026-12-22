"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  ExternalLinkIcon,
  EyeIcon,
  HandIcon,
  LightbulbIcon,
  type LucideIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Callout } from "../../_components/callout";
import { EnterButton } from "../../_components/enter-button";
import { LessonSummaryIdeas } from "../../_components/lesson-summary-ideas";
import { focusWhenLost } from "../../_utils/is-focus-lost";
import { QUESTION_FOCUS_CLASS } from "../../questions/focus-question";
import { LessonRichText } from "../../rich-text/lesson-rich-text";
import { RuleContrast } from "../rule-contrast";
import { type Drill, type LessonHref } from "./drill-types";
import { useDrillLine } from "./use-drill-line";

type DrillLesson = NonNullable<Drill["lesson"]>;

const DRILL_ICON: Readonly<Record<Drill["kind"], LucideIcon>> = {
  noGuessing: HandIcon,
  readCarefully: EyeIcon,
  reteach: LightbulbIcon,
  retry: RotateCcwIcon,
  spotTheTrap: TriangleAlertIcon,
};

function LessonLink({
  className,
  lesson,
  lessonHref,
}: {
  className?: string;
  lesson: DrillLesson;
  lessonHref: LessonHref;
}) {
  const t = useExtracted();

  return (
    <a
      className={cn(buttonVariants({ size: "sm", variant: "outline" }), "w-fit", className)}
      href={lessonHref(lesson.id)}
      rel="noopener"
      target="_blank"
    >
      {t("Go over the lesson")}
      <ExternalLinkIcon aria-hidden="true" data-icon="inline-end" />
      <span className="sr-only">{t("(opens in a new tab)")}</span>
    </a>
  );
}

export function DrillStartButton({ onStart }: { onStart: () => void }) {
  const t = useExtracted();

  return (
    <EnterButton onClick={onStart}>
      {t({
        description: "[start-button] Button that starts a learning activity.",
        message: "Start",
      })}
    </EnterButton>
  );
}

/** In the bar beside `DrillStartButton`: the lesson the idea comes from, kept open beside the practice. */
export function DrillLessonLink({
  drill,
  lessonHref,
}: {
  drill: Drill | null;
  lessonHref: LessonHref | null;
}) {
  const t = useExtracted();
  const lesson = drill?.kind === "reteach" ? drill.lesson : null;

  if (!lesson || !lessonHref) {
    return null;
  }

  return (
    <a
      className={cn(
        buttonVariants({ size: "xl", variant: "outline" }),
        "max-w-full shrink-0 max-lg:px-4",
      )}
      data-slot="question-second-action"
      href={lessonHref(lesson.id)}
      rel="noopener"
      target="_blank"
    >
      <BookOpenIcon aria-hidden="true" data-icon="inline-start" />
      {t("Go over the lesson")}
      <span className="sr-only">{t("(opens in a new tab)")}</span>
    </a>
  );
}

const MOST_MARKS = 5;

/** The questions this idea brings back, one mark each while they fit on a line, and their count. */
function RedoCount({ count }: { count: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {count <= MOST_MARKS && (
        <span aria-hidden="true" className="flex max-w-full gap-2">
          {Array.from({ length: count }, (_, index) => (
            <span
              className="bg-destructive/9 text-destructive-text ring-destructive/40 flex aspect-square w-11 min-w-0 items-center justify-center rounded-xl ring-1 ring-inset"
              key={index}
            >
              <XIcon className="size-4 max-w-1/2" />
            </span>
          ))}
        </span>
      )}

      <BigQuantity>
        {t("{count, plural, one {{amount} question to redo} other {{amount} questions to redo}}", {
          amount: format.number(count),
          count,
        })}
      </BigQuantity>
    </p>
  );
}

/**
 * A content gap's idea on a screen of its own before its questions: how many it brings back, the
 * lesson's title, then the idea in large text (a list when the lesson has several), and a rule's
 * forms side by side. Its host pins
 * `DrillLessonLink` and `DrillStartButton`.
 */
export function DrillIdeas({ count, drill }: { count: number; drill: Drill }) {
  const lesson = drill.kind === "reteach" ? drill.lesson : null;

  if (!lesson) {
    return null;
  }

  const [idea, ...more] = lesson.ideas;

  return (
    <section className="flex min-w-0 flex-col gap-6 wrap-anywhere">
      {count > 0 && <RedoCount count={count} />}
      <h2 className={cn("text-title", QUESTION_FOCUS_CLASS)} ref={focusWhenLost} tabIndex={-1}>
        {lesson.title}
      </h2>

      {idea && more.length === 0 ? (
        <p className="text-xl leading-8 lg:text-2xl lg:leading-9">
          <LessonRichText text={idea} />
        </p>
      ) : (
        <LessonSummaryIdeas ideas={lesson.ideas} />
      )}

      {lesson.rule && <RuleContrast contrast={lesson.rule.contrast} />}
    </section>
  );
}

export function DrillNote({ drill, lessonHref }: { drill: Drill; lessonHref: LessonHref | null }) {
  const drillLine = useDrillLine();
  const Icon = DRILL_ICON[drill.kind];
  const line = drillLine(drill);
  const lesson = drill.kind === "reteach" ? drill.lesson : null;

  if (lesson && lessonHref) {
    return <LessonLink lesson={lesson} lessonHref={lessonHref} />;
  }

  if (!line) {
    return null;
  }

  return (
    <Callout>
      <Icon aria-hidden="true" />
      <p className="font-medium">{line}</p>
    </Callout>
  );
}
