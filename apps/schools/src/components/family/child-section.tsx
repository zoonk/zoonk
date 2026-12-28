import { getChildPath } from "@/lib/family-paths";
import { showTimeOfDay } from "@/lib/school-clock";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  CalendarIcon,
  CalendarOffIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  ClockIcon,
  HomeIcon,
  ListChecksIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Face } from "../class/face";
import { TestDays } from "../tests/use-test-days";
import { SchoolLine, type ShownSchool } from "./school-line";

const COMING_ICONS = {
  closed: CalendarOffIcon,
  event: CalendarIcon,
  test: ListChecksIcon,
  work: BookOpenIcon,
} as const;

/** Whether they're there, as a mark and the time the class said so. */
export async function TodayMark({
  timeZone,
  today: { at, state },
}: {
  timeZone: string;
  today: FamilyChild["today"];
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const time = at && showTimeOfDay({ at, locale, timeZone });

  const marks = {
    away: { icon: <HomeIcon aria-hidden="true" className="size-5" />, label: t("Not at school") },
    here: { icon: <DoneMark className="size-5" />, label: t("At school") },
    late: { icon: <ClockIcon aria-hidden="true" className="size-5" />, label: t("Came in late") },
    noClasses: {
      icon: <CalendarOffIcon aria-hidden="true" className="size-5" />,
      label: t("No classes today"),
    },
    unknown: {
      icon: <CircleDashedIcon aria-hidden="true" className="text-muted-foreground size-5" />,
      label: t("We don’t know yet"),
    },
  };

  const { icon, label } = marks[state];

  return (
    <span className="flex shrink-0 items-center gap-2 text-sm font-medium sm:text-base">
      {icon}
      <span className={cn(state === "here" && "sr-only")}>
        {state === "unknown" ? null : label}
      </span>
      {state === "unknown" && <span className="sr-only">{label}</span>}
      {state === "here" && time}
    </span>
  );
}

/** What's coming in the next days: a test, work to hand in, a day without classes. */
export async function ComingDays({ child: { coming, languages, today } }: { child: FamilyChild }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return coming.length === 0 ? null : (
    <ListGroup>
      {coming.map(({ day, kind, name: called, opensOn, title }) => {
        const Icon = COMING_ICONS[kind];

        return (
          <ListRow key={`${day}-${kind}-${title}`}>
            <ListRowIcon>
              <Icon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {title ?? (called && readName({ language: locale, languages, name: called }))}
              </ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {day === today.day ? (
                t("Today")
              ) : (
                <TestDays day={day} opensOn={opensOn} today={today.day} />
              )}
            </ListRowTrailing>
          </ListRow>
        );
      })}
    </ListGroup>
  );
}

/** One child, their school, whether they're there today and what's coming. */
export async function ChildSection({
  child,
  children,
  school,
  timeZone,
}: {
  child: FamilyChild;
  /** All there is about them, for a parent with no other child. Without it, a tap opens it. */
  children?: React.ReactNode;
  school: ShownSchool | undefined;
  timeZone: string;
}) {
  const { className, id, initials, name, today } = child;

  const who = (
    <>
      <Face className="size-12 text-base" initials={initials} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="truncate text-xl font-semibold tracking-tight" id={`child-${id}`}>
          {name}
        </h2>
        <SchoolLine className={className} school={school} />
      </span>
      <TodayMark timeZone={timeZone} today={today} />
    </>
  );

  return (
    <section
      aria-labelledby={`child-${id}`}
      className={cn("flex flex-col", children ? "gap-10" : "gap-2")}
    >
      <div className="flex flex-col gap-2">
        {children ? (
          <div className="flex items-center gap-3.5 py-2">{who}</div>
        ) : (
          <LearnLink
            className="focus-visible:ring-ring/50 -mx-2 flex items-center gap-3.5 rounded-2xl p-2 outline-none focus-visible:ring-[3px]"
            href={getChildPath(id)}
          >
            {who}
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 shrink-0 rtl:-scale-x-100"
            />
          </LearnLink>
        )}
        <ComingDays child={child} />
      </div>
      {children}
    </section>
  );
}
