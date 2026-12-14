"use client";

import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ExternalLinkIcon,
  EyeIcon,
  HandIcon,
  LightbulbIcon,
  type LucideIcon,
  RotateCcwIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { Callout } from "../../_components/callout";
import { EnterButton } from "../../_components/enter-button";
import { LessonSummaryIdeas } from "../../_components/lesson-summary-ideas";
import { focusWhenLost } from "../../_utils/is-focus-lost";
import { QUESTION_FOCUS_CLASS } from "../../questions/focus-question";
import { LessonRichText } from "../../rich-text/lesson-rich-text";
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

function RedoCount({ count }: { count: number }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
 * lesson's title, then the idea in large text (a list when the lesson has several).
 */
export function DrillIdeas({
  count,
  drill,
  lessonHref,
}: {
  count: number;
  drill: Drill;
  lessonHref: LessonHref | null;
}) {
  const lesson = drill.kind === "reteach" ? drill.lesson : null;

  if (!lesson) {
    return null;
  }

  const [idea, ...more] = lesson.ideas;

  return (
    <section className="flex flex-col items-start gap-6">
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
      {lessonHref && <LessonLink lesson={lesson} lessonHref={lessonHref} />}
    </section>
  );
}

export function DrillNote({
  answered = false,
  drill,
  lessonHref,
}: {
  answered?: boolean;
  drill: Drill;
  lessonHref: LessonHref | null;
}) {
  const drillLine = useDrillLine();
  const Icon = DRILL_ICON[drill.kind];
  const line = answered ? null : drillLine(drill);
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
