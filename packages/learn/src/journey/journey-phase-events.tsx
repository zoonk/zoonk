"use client";

import {
  type PlanPhaseCheckpointView,
  type PlanPhaseView,
} from "@zoonk/core/plans/plan-view-contract";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Trickster } from "@zoonk/ui/components/trickster";
import { cn } from "@zoonk/ui/lib/utils";
import { RotateCcwIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindIcon } from "../_components/kind-tile";
import { ListRowChevronSpace } from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useFormatDuration } from "../_utils/time-format";
import { LearnLink } from "../learn-link";
import { MockSchedule } from "../mock/mock-schedule";
import { usePlanScreen } from "../plan/plan-context";
import { NearPlanDate, PlanDateText } from "../plan/plan-date-text";
import { type JourneyPathLinks } from "./journey-links";
import { getChallengeDate } from "./phase-dates";
import { RAIL_ROW_CLASS, type RailState, railProps } from "./rail";

export const PATH_ROW_CLASS = cn(
  "row-bleed data-highlighted:bg-muted data-highlighted:hover:bg-muted held-pressed:bg-muted focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 rounded-lg py-1.5 text-left text-sm transition-colors outline-none not-data-bleed:[--spacing-bleed:0px] focus-visible:ring-[3px] data-bleed:rounded-xl",
  RAIL_ROW_CLASS,
);

export const PATH_ROW_LEADING_CLASS =
  "relative z-10 flex size-4 shrink-0 items-center justify-center";

export function PathRowBody({
  children,
  value,
}: {
  children: React.ReactNode;
  value?: React.ReactNode;
}) {
  return (
    <span
      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5"
      data-slot="path-row-body"
    >
      <span
        className="@container/path-words flex min-w-0 flex-[1_1_9rem] flex-col wrap-break-word *:first:text-balance"
        data-slot="path-row-words"
      >
        {children}
      </span>
      {value && (
        <span className="grid max-w-full shrink-0 text-xs" data-slot="path-row-value">
          {value}
        </span>
      )}
    </span>
  );
}

const EVENT_ROW_CLASS = cn(PATH_ROW_CLASS, "hover:bg-muted/70");

const EVENT_DATE_CLASS = "text-muted-foreground text-xs";

const PENDING_REDOS_TITLE_ID = "plan-redos-title";

function EventRow({
  children,
  href,
  rail = null,
}: {
  children: React.ReactNode;
  href: string | null;
  rail?: RailState | null;
}) {
  const highlighted = rail === "place" ? "" : undefined;

  if (!href) {
    return (
      <div
        className={PATH_ROW_CLASS}
        data-highlighted={highlighted}
        data-slot="path-row"
        {...railProps(rail)}
      >
        {children}
        <ListRowChevronSpace />
      </div>
    );
  }

  return (
    <LearnLink
      className={EVENT_ROW_CLASS}
      data-highlighted={highlighted}
      data-slot="path-row"
      href={href}
      {...railProps(rail)}
    >
      {children}
      <RowChevron />
    </LearnLink>
  );
}

export function PendingRedoSection() {
  const t = useExtracted();
  const { plan, today } = usePlanScreen();

  if (!plan.pendingRedos?.length) {
    return null;
  }

  return (
    <PageSection aria-labelledby={PENDING_REDOS_TITLE_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={PENDING_REDOS_TITLE_ID}>{t("Lessons to redo")}</PageSectionTitle>
      </PageSectionHeader>

      <div className="flex flex-col divide-y">
        {plan.pendingRedos.map((redo) => (
          <EventRow href={null} key={redo.id}>
            <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
              <RotateCcwIcon aria-label={t("Redo")} className="size-4" role="img" />
            </span>
            <PathRowBody
              value={
                redo.date && (
                  <NearPlanDate className={EVENT_DATE_CLASS} isoDate={redo.date} today={today} />
                )
              }
            >
              <span className="font-medium">{redo.lessonTitle}</span>
            </PathRowBody>
          </EventRow>
        ))}
      </div>
    </PageSection>
  );
}

function PhaseCheckpointMark() {
  const { goal } = usePlanScreen();

  return goal.kind === "language" ? (
    <KindIcon kind="conversation" />
  ) : (
    <Trickster className="size-4" view="face" />
  );
}

export function CheckpointRow({
  checkpoint,
  links,
  phase,
  rail = null,
}: {
  checkpoint: PlanPhaseCheckpointView;
  links: JourneyPathLinks;
  phase: PlanPhaseView;
  rail?: RailState | null;
}) {
  const t = useExtracted();
  const { goal, paused, plan, today } = usePlanScreen();
  const isDone = checkpoint.state === "done";
  // A locked one is never in a session, so it keeps its planned day.
  const when = checkpoint.locked ? "date" : checkpoint.when;
  // A paused plan has nothing planned until the learner resumes, as `usePhaseEnd` says of phases.
  const planned = !isDone && !paused;
  const date = planned && when === "date" ? getChallengeDate({ phase, plan }) : null;

  return (
    <EventRow
      href={checkpoint.planItemId ? links.challenge(checkpoint.planItemId) : null}
      rail={isDone && rail ? "walked" : rail}
    >
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <PhaseCheckpointMark />
      </span>
      <PathRowBody
        value={
          <span className={EVENT_DATE_CLASS}>
            {isDone && t({ description: "The learner won this phase challenge.", message: "Won" })}
            {planned &&
              when === "nextSession" &&
              (checkpoint.date === today ? t("Today") : t("Next time"))}
            {date && "later" in date && t("Later")}
            {date && "isoDate" in date && <PlanDateText {...date} />}
          </span>
        }
      >
        <span className={cn("font-medium", isDone && "text-muted-foreground")}>
          {goal.kind === "language" ? t("Call") : t("The Trickster")}
        </span>
      </PathRowBody>
    </EventRow>
  );
}

export function usePhaseMocksLine() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({
    count,
    forNextSitting,
    nextSitting,
  }: {
    count: number;
    forNextSitting: boolean;
    nextSitting: string | null;
  }): string => {
    if (!forNextSitting) {
      return t("{count, plural, one {# mock exam} other {# mock exams}}", { count });
    }

    return nextSitting
      ? t(
          "{count, plural, one {# mock exam before your next exam date, {date}} other {# mock exams before your next exam date, {date}}}",
          { count, date: formatDate(nextSitting, "row") },
        )
      : t(
          "{count, plural, one {# mock exam before your next exam date} other {# mock exams before your next exam date}}",
          { count },
        );
  };
}

function MockRowEnd({
  hasHref,
  label,
  movable,
}: {
  hasHref: boolean;
  label: string;
  movable: string | null;
}) {
  if (movable) {
    return (
      <span className="relative z-10 -my-2 flex w-4 shrink-0 justify-end">
        <MockSchedule menuLabel={label} planItemId={movable} />
      </span>
    );
  }

  return hasHref ? <RowChevron /> : <ListRowChevronSpace />;
}

/**
 * A mock exam on the path: its day, and while it's still to come, a "…" that moves or skips it.
 */
export function MockRow({
  challengeHref,
  date,
  examHref,
  planItemId,
  rail = null,
}: {
  challengeHref: (planItemId: string) => string;
  date: string;
  examHref: string | null;
  planItemId: string | null;
  rail?: RailState | null;
}) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { plan } = usePlanScreen();
  const funded = plan.fundedMocks.find((mock) => mock.scheduledFor === date);
  const id = planItemId ?? funded?.id;
  const href = id ? challengeHref(id) : examHref;
  const movable = id && (!funded || funded.status === "todo") ? id : null;
  const title = t("Mock exam");

  return (
    <div
      className={cn(
        PATH_ROW_CLASS,
        "has-[a:hover]:bg-muted/70 has-[a:focus-visible]:ring-[3px]",
        "has-[a:focus-visible]:ring-ring/50",
      )}
      data-highlighted={rail === "place" ? "" : undefined}
      data-slot="path-row"
      {...railProps(rail)}
    >
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <span className="bg-background flex size-4 items-center justify-center rounded-full">
          <TimerIcon aria-hidden="true" className="text-kind-mock size-4" />
        </span>
      </span>
      <PathRowBody value={<PlanDateText className={EVENT_DATE_CLASS} isoDate={date} />}>
        {href ? (
          <LearnLink className="font-medium outline-none after:absolute after:inset-0" href={href}>
            {title}
          </LearnLink>
        ) : (
          <span className="font-medium">{title}</span>
        )}
        {funded?.minutes ? (
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {formatDuration(funded.minutes)}
          </span>
        ) : null}
      </PathRowBody>
      <MockRowEnd
        hasHref={href !== null}
        label={t("More options for {title}", { title })}
        movable={movable}
      />
    </div>
  );
}
