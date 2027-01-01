"use client";

import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type StudentDay as Day } from "@zoonk/core/schools/student/day-contract";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { ClassGoalLine } from "../goal/class-goal-line";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { TEAM_BUDDIES, TeamBuddy } from "../room/race-track";
import { DayCards, type SchoolEvent, useDueDay } from "./day-cards";
import { getItemPicture } from "./item-picture";
import { type OwnStudent } from "./own-student";
import { PickBuddyDoor } from "./pick-buddy-door";
import { StartCatchUp, StartItem } from "./start-item";
import { isTeen } from "./student-ages";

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

/** A student's Today: what's now, what's next as pictures, and nothing about what they owe. */
export function StudentDay({
  day,
  events,
  goal,
  hasLessons,
  language,
  languages,
  me: { age, buddy, personId },
  today,
}: {
  day: Day;
  events: readonly SchoolEvent[];
  goal: ClassGoal | null;
  /** Without lessons there's nothing to do here, only days to know about. */
  hasLessons: boolean;
  /** What's now, when it's a language. */
  language: React.ReactNode;
  languages: string[];
  me: Pick<OwnStudent, "age" | "buddy" | "personId">;
  today: string;
}) {
  const { catchUp, due, next, replies, speaking, tests, top } = day;
  const t = useExtracted();
  const locale = useAppLocale();
  const dueDay = useDueDay();
  const isOlder = isTeen(age);
  const now = top ?? (language ? null : (next[0] ?? null));
  const isDone = !now && !language && !catchUp;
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
            line={[
              readName({ language: locale, languages, name: now.subject.name }),
              dueDay({ item: now, today }),
            ]
              .filter(Boolean)
              .join(" · ")}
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
        day={day}
        events={events}
        first={hasLessons && !buddy && !isOlder && <PickBuddyDoor personId={personId} />}
        hasLanguage={Boolean(language)}
        languages={languages}
        missed={now || language ? missed : null}
        now={now}
        today={today}
      />
      {goal && (
        <ClassGoalLine className="mt-5 max-w-3xl" goal={goal} hasBuddies={!isOlder} isQuiet />
      )}
    </div>
  );
}
