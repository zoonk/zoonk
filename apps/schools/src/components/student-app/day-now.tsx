"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type StudentDay as Day } from "@zoonk/core/schools/student/day-contract";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { TEAM_BUDDIES, TeamBuddy } from "../room/race-track";
import { DayCards, type SchoolEvent, useDayLines } from "./day-cards";
import { getItemPicture } from "./item-picture";
import { PathDots } from "./path-dots";
import { StartCatchUp, StartItem } from "./start-item";

const NO_EVENTS: readonly SchoolEvent[] = [];

/** Done with everything: their class's four, at the flag. */
function AtTheFlag() {
  return (
    <span className="flex items-end">
      {TEAM_BUDDIES.map((kind, index) => (
        <TeamBuddy className="-me-2 h-20 w-auto lg:h-24" isHappy key={kind} team={index} />
      ))}
    </span>
  );
}

/** With everything done, or with nothing near where there's nothing to do here. */
function NothingNow({
  hasCards,
  hasLessons,
  isOlder,
}: {
  hasCards: boolean;
  hasLessons: boolean;
  isOlder: boolean;
}) {
  const t = useExtracted();

  if (hasLessons) {
    return (
      <SchoolCover
        {...(isOlder ? { picture: getKindPicture("goal") } : { art: <AtTheFlag /> })}
        title={t({
          description: "On a student's Today when nothing is left to do.",
          message: "All done",
        })}
      />
    );
  }

  return (
    !hasCards && (
      <SchoolCover
        picture={getKindPicture("nothing")}
        title={t({
          description: "On a student's Today when no test or school event is near.",
          message: "Nothing coming up",
        })}
      />
    )
  );
}

/** What's now as the cover and what's after it as cards: on their Today, and in one subject. */
export function DayNow({
  after,
  day,
  events = NO_EVENTS,
  first,
  hasBegun = true,
  hasLessons,
  isOlder,
  isSubject = false,
  language,
  languages,
  today,
}: {
  /** The page's own doors, after what there is to do. */
  after?: React.ReactNode;
  day: Day;
  events?: readonly SchoolEvent[];
  /** Before every other card. */
  first?: React.ReactNode;
  /** Before anything was given or done, nothing is finished either. */
  hasBegun?: boolean;
  /** Without lessons there's nothing to do here, only days to know about. */
  hasLessons: boolean;
  isOlder: boolean;
  /** Its name is the page's own. */
  isSubject?: boolean;
  /** What's now, when it's a language. */
  language: React.ReactNode;
  languages: string[];
  today: string;
}) {
  const { catchUp, due, next, replies, speaking, tests, top } = day;
  const t = useExtracted();
  const locale = useAppLocale();
  const lines = useDayLines(today);
  const now = top ?? (language ? null : (next[0] ?? null));
  const isDone = hasBegun && !now && !language && !catchUp;
  const hasCards = [due, events, replies, speaking, tests].some((things) => things.length > 0);

  const missed = catchUp && {
    days: catchUp
      .map(({ day: date }) => formatIsoDate({ isoDate: date, locale, role: "weekday", today }))
      .join(", "),
    title: t({
      description: "What a class did on the days a student wasn't at school.",
      message: "What you missed",
    }),
  };

  return (
    <div className="flex flex-col gap-4">
      <CoverShelf>
        {now && (
          <SchoolCover
            actions={<StartItem item={now} size="lg" />}
            chip={now.path && <PathDots {...now.path} />}
            line={
              <FactSegments
                facts={[
                  !isSubject && readName({ language: locale, languages, name: now.subject.name }),
                  lines.due(now),
                ]}
              />
            }
            picture={getItemPicture({ item: now, languages })}
            title={now.title}
          />
        )}
        {language}
        {!now && !language && missed && (
          <SchoolCover
            actions={<StartCatchUp />}
            line={missed.days}
            picture={getKindPicture("missed")}
            title={missed.title}
          />
        )}
        {isDone && <NothingNow hasCards={hasCards} hasLessons={hasLessons} isOlder={isOlder} />}
      </CoverShelf>
      <DayCards
        after={after}
        day={day}
        events={events}
        first={first}
        hasLanguage={Boolean(language)}
        languages={languages}
        missed={now || language ? missed : null}
        now={now}
        today={today}
      />
    </div>
  );
}
