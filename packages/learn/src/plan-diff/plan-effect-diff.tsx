"use client";

import { useExtracted } from "next-intl";
import { type ChangeEffect, useTopicNames } from "./change-names";
import { MovedChapters } from "./moved-chapters";
import { useAudienceText } from "./use-audience-text";

/**
 * A line in the effect's place while a change is worked out, when it can't be, or when there is
 * none. It keeps the room of the topics' line under it, where an `action` such as "Try again" goes,
 * so what follows holds still when the effect arrives.
 */
export function PlanEffectNote({
  action,
  busy = false,
  children,
}: {
  action?: React.ReactNode;
  busy?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1" data-slot="plan-change-effect">
      <p aria-busy={busy || undefined} className="text-muted-foreground text-sm" role="status">
        {children}
      </p>
      <div className="text-compact flex h-lh leading-snug">{action}</div>
    </div>
  );
}

/** The learner accepted other numbers: the ones under this line are today's, to answer again. */
function RepricedLine({ changes }: { changes: boolean }) {
  const t = useExtracted();

  return (
    <p className="text-sm font-medium" role="status">
      {changes
        ? t("Your plan changed since you saw this. Here’s what it does now.")
        : t("Your plan stays as it is.")}
    </p>
  );
}

function LessonCounts({ effect }: { effect: ChangeEffect }) {
  const t = useExtracted();
  const { lessonsAdded, lessonsRemoved } = effect;

  return (
    <p className="flex flex-wrap gap-x-4 font-mono text-sm tabular-nums">
      {lessonsAdded > 0 && (
        <span>
          {t({
            description: "Lessons a change adds to the learner's plan, as a signed count.",
            message: "{count, plural, one {+# lesson} other {+# lessons}}",
            values: { count: lessonsAdded },
          })}
        </span>
      )}
      {lessonsRemoved > 0 && (
        <span>
          {t({
            description:
              "Lessons a change takes out of the learner's plan, as a signed count with a minus sign.",
            message: "{count, plural, one {−# lesson} other {−# lessons}}",
            values: { count: lessonsRemoved },
          })}
        </span>
      )}
    </p>
  );
}

/** The topics the lessons are from, unless the title over them already says so. */
function LessonTopics({ title, topics }: { title?: string; topics: readonly string[] }) {
  const names = useTopicNames()(topics);

  if (names.length === 0 || title?.includes(names)) {
    return null;
  }

  return <p className="text-muted-foreground text-compact leading-snug wrap-anywhere">{names}</p>;
}

/**
 * What a plan change does: the chapters it moves, or the lessons it adds and takes out and the
 * topics they're from.
 * `summary={false}` where the screen's own words already count the lessons.
 */
export function PlanEffectDiff({
  effect,
  repriced = false,
  summary = true,
  title,
}: {
  effect: ChangeEffect | null;
  repriced?: boolean;
  summary?: boolean;
  title?: string;
}) {
  const audienceText = useAudienceText();
  const moves = effect !== null && effect.lessonsAdded + effect.lessonsRemoved > 0;
  const chapters = effect?.chapters;

  if (!repriced && !effect?.audience && !moves && !chapters) {
    return null;
  }

  const showLessons = moves && !effect.audience && !chapters;

  return (
    <div className="flex flex-col gap-1" data-slot="plan-change-effect">
      {repriced && <RepricedLine changes={effect !== null} />}
      {effect?.audience && <p className="text-sm">{audienceText(effect.audience)}</p>}
      {chapters && <MovedChapters chapters={chapters} />}
      {showLessons && summary && <LessonCounts effect={effect} />}
      {showLessons && <LessonTopics title={title} topics={effect.topics ?? []} />}
    </div>
  );
}
