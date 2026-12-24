import { showComingDay, showTimeOfDay } from "@/lib/school-clock";
import { getChildPath } from "@/lib/school-paths";
import {
  getChildren,
  getMeetingsTogether,
  getQuestions,
} from "@zoonk/core/schools/families/get-family";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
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
  CalendarOffIcon,
  CircleDashedIcon,
  ClockIcon,
  HomeIcon,
  ListChecksIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Face } from "../class/face";
import { MeetingsTogether } from "./meetings-together";
import { QuestionCard } from "./question-card";
import { SchoolLine, type ShownSchool } from "./school-line";

const COMING_ICONS = { closed: CalendarOffIcon, test: ListChecksIcon, work: BookOpenIcon } as const;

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

/**
 * One child, whether they're at school, and what's coming.
 * @lintignore The site's pictures draw it (`scripts/marketing/studio`).
 */
export async function ChildSection({
  child,
  school,
  timeZone,
}: {
  child: FamilyChild;
  school: ShownSchool | undefined;
  timeZone: string;
}) {
  const locale = await getAppLocale();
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
          {coming.map(({ day, kind, name: called, title }) => {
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
                  {showComingDay({ day, locale, today: today.day })}
                </ListRowTrailing>
              </ListRow>
            );
          })}
        </ListGroup>
      )}
    </section>
  );
}

/**
 * A family's Today: what needs an answer, then each child, from every school they go to. Someone who also
 * works at a school finds it under their own day.
 */
export async function FamilyDay({ isOnly }: { isOnly: boolean }) {
  const [t, mine, children, questions, meetings] = await Promise.all([
    getExtracted(),
    getMySchools(),
    getChildren(),
    getQuestions(),
    getMeetingsTogether(),
  ]);

  if (children.status !== "ready" || children.data.length === 0) {
    return null;
  }

  const schools = new Map(mine?.schools.map((school) => [school.id, school]));
  const waiting = questions.status === "ready" ? questions.data : [];
  const together = meetings.status === "ready" ? meetings.data : [];
  const inARow = new Set(together.map(({ deliveryId }) => deliveryId));
  const asked = waiting.filter(({ deliveryId }) => !inARow.has(deliveryId));

  return (
    <div className="flex flex-col gap-10">
      {asked.map((question) => (
        <QuestionCard key={question.deliveryId} question={question} />
      ))}
      {[...Map.groupBy(together, ({ schoolId }) => schoolId)].map(([id, picks]) => (
        <MeetingsTogether key={id} picks={picks} />
      ))}
      {isOnly && asked.length === 0 && together.length === 0 && (
        <p className="flex items-center gap-2.5 text-lg">
          <DoneMark className="size-6" />
          {t({
            description: "A family's page, when no school asks them anything.",
            message: "Nothing to do today",
          })}
        </p>
      )}
      {children.data.map((child) => (
        <ChildSection
          child={child}
          key={child.id}
          school={schools.get(child.schoolId)}
          timeZone={schools.get(child.schoolId)?.timeZone ?? "UTC"}
        />
      ))}
    </div>
  );
}
