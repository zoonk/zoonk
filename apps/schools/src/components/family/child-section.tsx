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
async function TodayMark({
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
    <span className="flex shrink-0 items-center gap-2 text-base font-medium">
      {icon}
      <span className={cn(state === "here" && "sr-only")}>
        {state === "unknown" ? null : label}
      </span>
      {state === "unknown" && <span className="sr-only">{label}</span>}
      {state === "here" && time}
    </span>
  );
}

/** One child, whether they're at school, and what's coming. */
export async function ChildSection({
  child,
  school,
  timeZone,
}: {
  child: FamilyChild;
  school: ShownSchool | undefined;
  timeZone: string;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const { className, coming, id, initials, languages, name, today } = child;

  return (
    <section aria-labelledby={`child-${id}`} className="flex flex-col gap-2">
      <LearnLink
        className="focus-visible:ring-ring/50 -mx-2 flex items-center gap-3.5 rounded-2xl p-2 outline-none focus-visible:ring-[3px]"
        href={getChildPath(id)}
      >
        <Face className="size-12 text-base" initials={initials} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="truncate text-xl font-semibold tracking-tight" id={`child-${id}`}>
            {name}
          </h2>
          <SchoolLine className={className} school={school} />
        </span>
        <TodayMark timeZone={timeZone} today={today} />
      </LearnLink>
      {coming.length > 0 && (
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
      )}
    </section>
  );
}
