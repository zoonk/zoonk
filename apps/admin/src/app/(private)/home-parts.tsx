import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { Link } from "@/components/link";
import {
  STAT_TILES_CLASS,
  STAT_TILE_ROWS_CLASS,
  StatChangeAmount,
  StatTile,
  StatTileSkeleton,
} from "@/components/stat-tile";
import { StateMark } from "@/components/state-mark";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatUsd } from "@/lib/ai-format";
import { formatCount, formatDate, formatDayRange, formatPercent } from "@/lib/format";
import { formatDuration } from "@/lib/format-duration";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Stat, StatIcon, StatLabel } from "@zoonk/ui/components/stat";
import { cn } from "@zoonk/ui/lib/utils";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import {
  BookCheckIcon,
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CpuIcon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";
import { type Route } from "next";
import { pageIcon } from "./admin-navigation";
import { type AttentionItem, type WeekNumber, type loadWeek } from "./home-data";
import { toPercent } from "./stats/_utils/metric-trend";
import { buildCustomPeriodQuery } from "./stats/_utils/stats-period";

const formatNumber = (value: number) => value.toLocaleString("en");

/**
 * What waits, as one tile each: its page's icon and name, how many, and since when. Something that
 * failed is pink-red, the color failure has on every page; work waiting its turn is neutral.
 */
export function AttentionTiles({ items }: { items: AttentionItem[] }) {
  if (items.length === 0) {
    return (
      <AdminSectionEmpty>
        <CheckIcon
          aria-hidden="true"
          className="text-success me-1.5 inline size-4 align-[-0.2em]"
        />
        Nothing needs attention.
      </AdminSectionEmpty>
    );
  }

  return (
    <ul className={STAT_TILES_CLASS}>
      {items.map((item) => {
        const Icon = pageIcon(item.href);

        return (
          <li className={STAT_TILE_ROWS_CLASS} key={item.href}>
            <Stat
              className={cn(
                STAT_TILE_ROWS_CLASS,
                "group hover:bg-muted/50 gap-2 transition-colors",
              )}
              render={<Link href={item.href} />}
            >
              {/* Labeled as the week's tiles under them are; the chevron says it opens the queue. */}
              <StatLabel className="items-start">
                <StatIcon className={item.failed ? "text-destructive" : "text-muted-foreground"}>
                  <Icon />
                </StatIcon>
                <span className="min-w-0 flex-1">{item.title}</span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="text-faint group-hover:text-foreground size-4 shrink-0"
                />
              </StatLabel>
              <span className="flex min-w-0 flex-col gap-2">
                <span
                  className={cn("text-readout text-3xl", item.failed && "text-destructive-text")}
                >
                  {formatNumber(item.count)}
                </span>
                <AttentionDetail item={item} />
              </span>
            </Stat>
          </li>
        );
      })}
    </ul>
  );
}

async function AttentionDetail({ item }: { item: AttentionItem }) {
  const timeZone = await getAdminTimeZone();

  if (item.byState) {
    return (
      <span className="text-compact flex flex-wrap gap-x-3 gap-y-1">
        {item.byState.map((part) => (
          <StateMark key={part.state} state={part.state}>
            {formatCount(part.count, part.state, part.state)}
          </StateMark>
        ))}
      </span>
    );
  }

  if (!item.oldest) {
    return null;
  }

  return (
    <span className="text-muted-foreground text-compact flex items-start gap-1.5">
      <ClockIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span className="min-w-0">
        Oldest <span className="whitespace-nowrap">{formatDate(item.oldest, { timeZone })}</span>
      </span>
    </span>
  );
}

const SKELETON_TILES = 2;

export function AttentionTilesSkeleton() {
  return (
    <div aria-hidden="true" className={STAT_TILES_CLASS}>
      {Array.from({ length: SKELETON_TILES }, (_, index) => (
        <Stat className="gap-2" key={index}>
          <span className="flex h-4 items-center">
            <Skeleton className="h-3 w-28" />
          </span>
          <span className="flex h-7.5 items-center">
            <Skeleton className="h-7 w-10" />
          </span>
          <span className="flex h-5 items-center">
            <Skeleton className="h-3 w-32 max-w-full" />
          </span>
        </Stat>
      ))}
    </div>
  );
}

function trendOf(number: WeekNumber, title: string) {
  return {
    before: DAYS_PER_WEEK,
    label: `${title} a day, the last 14 complete days`,
    periods: { before: "Week before", current: "Last 7 days" },
    values: number.daily,
  };
}

type Week = Awaited<ReturnType<typeof loadWeek>>;

function ShareTile({
  href,
  share,
  title,
  signupDates,
}: {
  href: Route;
  share: Week["repeat"];
  title: string;
  signupDates?: string;
}) {
  const current = toPercent(share.current);
  const previous = toPercent(share.previous);
  const empty = signupDates ? "No signups" : "No active learners";

  return (
    <StatTile
      detail={
        <span className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-x-2">
            <span>
              {current === null
                ? empty
                : `${formatNumber(share.current.numerator)} of ${formatNumber(share.current.denominator)}`}
            </span>
            {current !== null && previous !== null ? (
              <StatChangeAmount
                change={{ by: "points", current, format: formatPercent, previous }}
              />
            ) : null}
          </span>
          {current === null ? null : (
            <Meter as="span" className="my-1">
              <MeterFill as="span" share={share.current.numerator / share.current.denominator} />
            </Meter>
          )}
          {signupDates ? <span>{signupDates}</span> : null}
        </span>
      }
      href={href}
      icon={<CalendarDaysIcon />}
      title={title}
      value={formatPercent(current)}
    />
  );
}

function RetentionTile({ share, title }: { share: Week["week2"]; title: string }) {
  const { end, previousStart } = share.cohort;
  const query = buildCustomPeriodQuery({ end, start: previousStart });

  return (
    <ShareTile
      href={`/stats/learning?view=retention&${query}`}
      share={share}
      signupDates={formatDayRange(share.cohort)}
      title={title}
    />
  );
}

const WEEK_GRID = "grid grid-cols-2 gap-2 lg:grid-cols-3";

export function WeekTiles({ week }: { week: Week }) {
  const query = buildCustomPeriodQuery(week.period);
  const activeHref = `/stats/engagement?view=active-learners&${query}` as const;

  return (
    <>
      <AdminSection
        title="Last 7 complete days"
        description={`${formatDayRange(week.period)} · Registered learners`}
      >
        <div className={WEEK_GRID}>
          <StatTile
            change={{ ...week.activeLearners, fall: "watch", format: formatNumber, rise: "good" }}
            href={activeHref}
            icon={<UsersIcon />}
            title="Active learners"
            trend={trendOf(week.activeLearners, "Active learners")}
            value={formatNumber(week.activeLearners.current)}
          />

          <ShareTile href={activeHref} share={week.repeat} title="Studied 2+ days" />

          <StatTile
            change={{ ...week.signups, fall: "watch", format: formatNumber, rise: "good" }}
            href={`/stats/growth?view=new-signups&${query}`}
            icon={<UserPlusIcon />}
            title="New signups"
            trend={trendOf(week.signups, "New signups")}
            value={formatNumber(week.signups.current)}
          />

          <StatTile
            change={{ ...week.finishers, fall: "watch", format: formatNumber, rise: "good" }}
            href={`/stats/engagement?view=lesson-finishers&${query}`}
            icon={<BookCheckIcon />}
            title="Lesson finishers"
            trend={trendOf(week.finishers, "Lesson finishers")}
            value={formatNumber(week.finishers.current)}
          />

          <StatTile
            change={{ ...week.time, fall: "watch", format: formatDuration, rise: "good" }}
            href={`/stats/engagement?view=total-learning-time&${query}`}
            icon={<ClockIcon />}
            title="Learning time"
            trend={trendOf(week.time, "Learning time")}
            value={formatDuration(week.time.current)}
          />

          <StatTile
            change={{ ...week.spend, format: formatUsd, rise: "watch" }}
            href="/ai"
            icon={<CpuIcon />}
            plainValue
            title="All AI spend"
            trend={trendOf(week.spend, "AI spend")}
            value={formatUsd(week.spend.current)}
          />
        </div>
      </AdminSection>
      <AdminSection
        title="Study after signup"
        description="Signup weeks compared with the week before"
      >
        <div className={WEEK_GRID}>
          <RetentionTile share={week.week2} title="Days 7–13" />
          <RetentionTile share={week.week5} title="Days 28–34" />
        </div>
      </AdminSection>
    </>
  );
}

export function WeekTilesSkeleton() {
  return (
    <div className={WEEK_GRID}>
      {Array.from({ length: 6 }, (_, index) => (
        <StatTileSkeleton key={index} trend="periods" />
      ))}
    </div>
  );
}
