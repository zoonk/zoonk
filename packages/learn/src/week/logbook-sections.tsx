"use client";

import { getTrophy } from "@zoonk/core/milestones/milestone-rules";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { ArrowUpIcon, TrendingUpIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { GoalRing } from "../_components/goal-ring";
import { KindMark, type LearnKind } from "../_components/kind-tile";
import {
  CURRENT_ROW_CLASS,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { PageSectionTitle } from "../_components/page";
import { StepDetail, StepHeader, StepRow, StepRows, StepTitle } from "../_components/step-card";
import {
  WEEK_DAY_CLASS,
  WEEK_ROW_CLASS,
  WeekDayLetter,
  WeekDayLetterSkeleton,
  WeekDayRing,
} from "../_components/week-row";
import { useFormatShare } from "../_utils/percent";
import { useFormatDuration } from "../_utils/time-format";
import { useChallengeWinsLabel } from "../collection/use-challenge-wins-label";
import { LearnLink } from "../learn-link";
import { useLogbook } from "./logbook-context";

export function WeekRings() {
  const t = useExtracted();
  const { recap } = useLogbook();
  const studied = recap.days.filter((day) => day.studied).length;

  return (
    <div
      aria-label={t(
        "{count, plural, =0 {# days studied} one {# day studied} other {# days studied}}",
        { count: studied },
      )}
      className={WEEK_ROW_CLASS}
      data-slot="week-rings"
      role="img"
    >
      {recap.days.map((day) => (
        <span className={WEEK_DAY_CLASS} key={day.date.toISOString()}>
          <WeekDayRing isToday={day.isToday} studied={day.studied} />
          <WeekDayLetter date={day.date} isToday={day.isToday} />
        </span>
      ))}
    </div>
  );
}

/** The week's empty rings with a blank line under each, at the loaded row's size. */
export function WeekRingsSkeleton() {
  return (
    <div aria-hidden="true" className={WEEK_ROW_CLASS}>
      {Array.from({ length: DAYS_PER_WEEK }, (_, index) => (
        <span className={WEEK_DAY_CLASS} key={index}>
          <GoalRing share={0} />
          <WeekDayLetterSkeleton />
        </span>
      ))}
    </div>
  );
}

const ENDS_SENTENCE = /[.!?…]$/u;

export function WeekHeader() {
  const t = useExtracted();
  const { learnerName, recap } = useLogbook();
  const finished = recap.phasesFinished[0];
  const studied = recap.ready && recap.week.daysStudied.length > 0;

  return (
    <StepHeader>
      {studied && (
        <StepTitle className="wrap-anywhere">
          {learnerName ? t("What a week, {name}!", { name: learnerName }) : t("What a week!")}
        </StepTitle>
      )}

      {!studied && (
        <StepTitle>
          {recap.ready ? t("A quiet week") : t("Your first weekly summary comes this Sunday")}
        </StepTitle>
      )}

      {studied && finished && (
        <StepDetail>
          {ENDS_SENTENCE.test(finished.name)
            ? t("You finished {name}", { name: finished.name })
            : t("You finished {name}.", { name: finished.name })}
        </StepDetail>
      )}
      {!studied && recap.ready && <StepDetail>{t("Every week starts fresh.")}</StepDetail>}
    </StepHeader>
  );
}

/** A gain over the week before, in progress blue, under one readout: time, or questions when only they grew. */
function Gain({ children }: { children: string }) {
  return (
    <span className="text-success-text flex items-center gap-1 font-mono text-xs font-medium tabular-nums">
      <ArrowUpIcon aria-hidden="true" className="size-3.5" />
      {children}
    </span>
  );
}

export function WeekReadouts() {
  const t = useExtracted();
  const formatDuration = useFormatDuration();
  const { recap } = useLogbook();
  const { minutes, questions } = recap.comparison;

  return (
    <div className="flex w-full flex-wrap gap-x-10 gap-y-4">
      <p className="flex flex-col gap-1">
        <BigQuantity>{formatDuration(recap.week.minutes)}</BigQuantity>
        {minutes > 0 && (
          <Gain>
            {t({
              description:
                "[study-duration] Under the week's study time: how much more than the week before, after an up arrow, such as “4 hr 1 min more”.",
              message: "{time} more",
              values: { time: formatDuration(minutes) },
            })}
          </Gain>
        )}
      </p>
      <p className="flex flex-col gap-1">
        <BigQuantity>
          {t({
            description:
              "[assessment-count] Number of questions in an assessment or practice activity, including questions answered.",
            message: "{count, plural, one {# question} other {# questions}}",
            values: { count: recap.week.questions },
          })}
        </BigQuantity>
        {minutes <= 0 && questions > 0 && (
          <Gain>
            {t({
              description:
                "[question-count] Under the week's questions: how many more than the week before, after an up arrow, such as “12 more”.",
              message: "{count, number} more",
              values: { count: questions },
            })}
          </Gain>
        )}
      </p>
    </div>
  );
}

/** Rows beside one that opens a page keep its chevron's room, so their values end with its. */
type RowEnd = { chevronSpace: boolean };

function CountRow({
  chevronSpace,
  icon,
  label,
  value,
}: RowEnd & { icon: React.ReactNode; label: string; value: number }) {
  const format = useFormatter();

  if (value === 0) {
    return null;
  }

  return (
    <StepRow>
      {icon}
      <span className="min-w-0 flex-1 font-medium">{label}</span>
      <span className="shrink-0 font-mono font-medium tabular-nums">{format.number(value)}</span>
      {chevronSpace && <ListRowChevronSpace />}
    </StepRow>
  );
}

function NameRow({
  chevronSpace,
  children,
  icon,
  label,
}: RowEnd & { children: React.ReactNode; icon: React.ReactNode; label: string }) {
  return (
    <StepRow>
      {icon}
      <span className="flex min-w-0 flex-1 items-center gap-x-3 gap-y-1 wrap-anywhere @max-xs:flex-col @max-xs:items-stretch">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground min-w-0 flex-1 text-end @max-xs:text-start">
          {children}
        </span>
      </span>
      {chevronSpace && <ListRowChevronSpace />}
    </StepRow>
  );
}

/** The week's challenge wins beside the trophy's medal as it stood at the week's end, opening the collection. */
function ChallengeWinsRow({ count }: { count: number }) {
  const format = useFormatter();
  const label = useChallengeWinsLabel();
  const { hrefs, recap } = useLogbook();
  const trophy = getTrophy(recap.challengeWins);

  if (count === 0 || !trophy) {
    return null;
  }

  return (
    <StepRow className="py-0">
      <LearnLink
        className="group/busy focus-visible:ring-ring/50 hover:text-foreground flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md py-2.75 outline-none focus-visible:ring-[3px]"
        data-slot="logbook-challenge-wins"
        href={hrefs.collection}
      >
        {/* Wider than the other rows' 16px marks so its rim shows the tier; it keeps their slot, so labels share one edge. */}
        <ChallengeMedal className="-mx-0.5 size-5 shrink-0" tier={trophy.tier} />
        <span className="min-w-0 flex-1 font-medium">{label}</span>
        <span className="shrink-0 font-mono font-medium tabular-nums">{format.number(count)}</span>
        <RowChevron />
      </LearnLink>
    </StepRow>
  );
}

/** Wrapped, since a step row sizes and grays any icon that is its direct child. */
function KindRowMark({ kind }: { kind: LearnKind }) {
  return (
    <span className="flex size-4 shrink-0 items-center justify-center">
      <KindMark kind={kind} />
    </span>
  );
}

/** A row with nothing to say isn't drawn, so a light week is a short list. */
export function WeekRows() {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const { recap } = useLogbook();
  const { fixes, newIdeas, reviews } = recap.buddyAte;
  const wins = recap.badges.length;
  const chevronSpace = wins > 0;
  const { turnaround } = recap;

  return (
    <StepRows className="@container">
      <CountRow
        chevronSpace={chevronSpace}
        icon={<KindRowMark kind="lesson" />}
        label={t("New topics")}
        value={newIdeas}
      />
      <CountRow
        chevronSpace={chevronSpace}
        icon={<KindRowMark kind="review" />}
        label={t("Reviews done")}
        value={reviews}
      />
      <CountRow
        chevronSpace={chevronSpace}
        icon={<KindRowMark kind="mistakes" />}
        label={t("Mistakes fixed")}
        value={fixes}
      />
      <ChallengeWinsRow count={wins} />

      {turnaround && (
        <NameRow
          chevronSpace={chevronSpace}
          icon={<TrendingUpIcon aria-hidden="true" />}
          label={t("Most improved")}
        >
          {t({
            description:
              'A topic and how its share of right answers grew in a week: "Fractions · 40% to 85%".',
            message: "{topic} · {from} to {to}",
            values: {
              from: formatShare(turnaround.from),
              to: formatShare(turnaround.to),
              topic: turnaround.name,
            },
          })}
        </NameRow>
      )}
    </StepRows>
  );
}

/** What the week leads to, drawn as the next lesson's row, which Start opens. */
export function WeekUpNext() {
  const t = useExtracted();
  const { nextFocus } = useLogbook().recap;

  if (!nextFocus) {
    return null;
  }

  return (
    <section aria-labelledby="week-up-next" className="flex w-full flex-col gap-2">
      <PageSectionTitle id="week-up-next">{t("Up next")}</PageSectionTitle>
      <ListRow className={CURRENT_ROW_CLASS}>
        <ListRowLeading>
          <KindMark kind="lesson" />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="text-base font-semibold text-balance">
            {nextFocus.title}
          </ListRowTitle>
        </ListRowContent>
      </ListRow>
    </section>
  );
}
