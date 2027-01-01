"use client";

import { showComingDay } from "@/lib/school-clock";
import { getSubjectPath } from "@/lib/school-paths";
import { type ClassGoal } from "@zoonk/core/schools/goal/class-goal";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type StudentDay as Day, type DayItem } from "@zoonk/core/schools/student/day-contract";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BUDDY_KINDS } from "@zoonk/learn/buddies/buddy-labels";
import { Buddy } from "@zoonk/ui/components/buddy";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { LazyBuddyDialog } from "../buddy/lazy-buddy-dialog";
import { SCHOOL_LOOK } from "../buddy/school-buddy";
import { ClassGoalLine } from "../goal/class-goal-line";
import { Door, Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { TEAM_BUDDIES, TeamBuddy } from "../room/race-track";
import { useTestDays } from "../tests/use-test-days";
import { ItemDoor } from "./item-door";
import { getItemPicture, getOwnSubjectPicture } from "./item-picture";
import { type OwnStudent } from "./own-student";
import { StartCatchUp, StartItem } from "./start-item";

export type SchoolEvent = { day: string; title: string };

/** Three cards, and the fourth says how many more there are. */
const MOST = 3;
/** From here on nobody is asked to pick a character, and the class's week is drawn without any. */
const TEEN = 13;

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

/** On a student's Today until they pick one, and never again. */
function PickBuddyDoor({ personId }: { personId: string }) {
  const t = useExtracted();
  const opener = useRef<Element | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  return (
    <>
      <Door
        art={
          <span className="flex items-end justify-center">
            {BUDDY_KINDS.slice(0, MOST).map((kind) => (
              <Buddy
                {...SCHOOL_LOOK}
                className="[--buddy-height:3rem]"
                fit="ink"
                key={kind}
                kind={kind}
              />
            ))}
          </span>
        }
        open={{
          onClick: () => {
            opener.current = document.activeElement;
            setIsPicking(true);
          },
        }}
        title={t("Choose your buddy")}
      />
      {isPicking && (
        <LazyBuddyDialog
          buddy={null}
          onClose={() => {
            setIsPicking(false);

            if (opener.current instanceof HTMLElement) {
              opener.current.focus();
            }
          }}
          personId={personId}
        />
      )}
    </>
  );
}

/** A student's Today: what's now, what's next as pictures, and nothing about what they owe. */
export function StudentDay({
  day: { catchUp, due, next, replies, speaking, tests, top },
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
  const t = useExtracted();
  const locale = useAppLocale();
  const showDays = useTestDays();
  const [showsAll, setShowsAll] = useState(false);
  const isTeen = age !== null && age >= TEEN;

  // A day that passed isn't shown: something late is simply next.
  const dueDay = ({ dueOn, opensOn }: DayItem) =>
    dueOn && dueOn >= today ? showDays({ day: dueOn, opensOn, today }) : null;

  const wrote = t("Your teacher wrote");

  const testLine = (item: DayItem) => {
    if (item.isAgain) {
      return t({
        description: "Takes a test they already handed in once more.",
        message: "Try again",
      });
    }

    return item.isMissed
      ? t({
          description: "A test a student missed, which only their teacher can give them.",
          message: "With your teacher",
        })
      : dueDay(item);
  };

  const now = top ?? (language ? null : (next[0] ?? null));
  const others = next.filter((item) => item !== now);

  const nameOf = ({ name }: DayItem["subject"]) => readName({ language: locale, languages, name });

  const missedDays = (catchUp ?? [])
    .map(({ day }) => formatIsoDate({ isoDate: day, locale, role: "weekday", today }))
    .join(", ");

  const missedTitle = t({
    description: "What a class did on the days a student wasn't at school.",
    message: "What you missed",
  });

  const show = (item: DayItem, line: React.ReactNode, isLetter = false) => (
    <ItemDoor
      item={item}
      key={item.key}
      languages={languages}
      picture={isLetter ? "message" : undefined}
    >
      {line}
    </ItemDoor>
  );

  const cards = [
    ...(hasLessons && !buddy && !isTeen ? [<PickBuddyDoor key="buddy" personId={personId} />] : []),
    ...(catchUp && (now || language)
      ? [
          <Door key="missed" kind="missed" open={{ href: "/catch-up" }} title={missedTitle}>
            {missedDays}
          </Door>,
        ]
      : []),
    ...replies.map((item) => show(item, wrote, true)),
    ...due.map((item) => show(item, item.hasWords ? wrote : dueDay(item), item.hasWords)),
    ...tests.map((item) => show(item, testLine(item))),
    ...events.map(({ day, title }) => (
      <Door key={`${day}-${title}`} kind="plan" title={title}>
        {day === today ? t("Today") : showComingDay({ day, locale, today })}
      </Door>
    )),
    ...speaking
      .slice(language ? 1 : 0)
      .map(({ subject }) => (
        <Door
          key={subject.id}
          open={{ href: getSubjectPath(subject.id) }}
          picture={getOwnSubjectPicture({ languages, subject })}
          title={nameOf(subject)}
        />
      )),
    ...others.map((item) => show(item, null)),
  ];

  // One over the limit fits where "1 more" would be.
  const isCut = !showsAll && cards.length > MOST + 1;
  const isDone = !now && !language && !catchUp;

  return (
    <div className="flex flex-col gap-4">
      <CoverShelf>
        {now && (
          <SchoolCover
            actions={<StartItem item={now} size="lg" />}
            line={[nameOf(now.subject), dueDay(now)].filter(Boolean).join(" · ")}
            picture={getItemPicture({ item: now, languages })}
            title={now.title}
          />
        )}
        {language}
        {!now && !language && catchUp && (
          <SchoolCover
            actions={<StartCatchUp />}
            line={missedDays}
            picture={getKindPicture("missed")}
            title={missedTitle}
          />
        )}
        {isDone && hasLessons && (
          <SchoolCover
            {...(isTeen ? { picture: getKindPicture("goal") } : { art: <AtTheFlag /> })}
            title={t({
              description: "On a student's Today when nothing is left to do.",
              message: "All done",
            })}
          />
        )}
        {isDone && !hasLessons && cards.length === 0 && (
          <SchoolCover
            picture={getKindPicture("nothing")}
            title={t({
              description: "On a student's Today when no test or school event is near.",
              message: "Nothing coming up",
            })}
          />
        )}
      </CoverShelf>
      {cards.length > 0 && (
        <Doors>
          {isCut ? cards.slice(0, MOST) : cards}
          {isCut && (
            <Door
              art={
                <span className="bg-background grid size-[60cqw] place-items-center rounded-full">
                  <EllipsisIcon aria-hidden="true" className="text-muted-foreground size-[45%]" />
                </span>
              }
              open={{ onClick: () => setShowsAll(true) }}
              title={t({
                description:
                  "[button] Opens the list of everything that waits for somebody, past the first ones.",
                message: "{count, number} more",
                values: { count: cards.length - MOST },
              })}
            />
          )}
        </Doors>
      )}
      {goal && (
        <ClassGoalLine className="mt-5 max-w-3xl" goal={goal} hasBuddies={!isTeen} isQuiet />
      )}
    </div>
  );
}
