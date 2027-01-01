"use client";

import { ReadAloudButton } from "@/components/family/read-aloud-button";
import { useReadAloud } from "@/components/family/use-read-aloud";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type StudentDay as Day, type DayItem } from "@zoonk/core/schools/student/day-contract";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { TEAM_BUDDIES, TeamBuddy } from "../room/race-track";
import { getItemPicture } from "./item-picture";
import { type SchoolEvent } from "./student-day";
import { useOpenItem } from "./use-open-item";

/** As many as a small hand finds under the big one. */
const MOST = 4;

const LARGE = 288;
const SMALL = 64;

type Thing = { item: DayItem | null; key: string; picture: LessonIcon | null; title: string };

const PLAY_CLASS =
  "size-24 shrink-0 rounded-full sm:size-32 [&_svg]:size-11! [&_svg]:fill-current sm:[&_svg]:size-14!";

function PlayButton({ item }: { item: DayItem }) {
  const t = useExtracted();
  const { href, isOpening, open } = useOpenItem(item);

  const label = t({
    description: "[start-button] Begins a lesson, a practice or a task.",
    message: "Start",
  });

  const mark = <PlayIcon aria-hidden="true" className="translate-x-[6%]" />;

  return href ? (
    <LearnLink aria-label={label} className={cn(buttonVariants(), PLAY_CLASS)} href={href}>
      {mark}
    </LearnLink>
  ) : (
    <Button aria-label={label} className={PLAY_CLASS} disabled={isOpening} onClick={open}>
      {isOpening ? <Spinner aria-hidden="true" /> : mark}
    </Button>
  );
}

function BigPicture({ children, words }: { children: React.ReactNode; words: string }) {
  return (
    <div className="bg-success/15 relative grid aspect-square w-full max-w-[min(30rem,52dvh)] place-items-center rounded-[2.5rem]">
      {children}
      <span className="absolute inset-e-4 top-4">
        <ReadAloudButton language={useAppLocale()} lines={[words]} />
      </span>
    </div>
  );
}

/** Everything done: the class's four at the flag, and nothing to press but hearing it. */
function AllDone() {
  const t = useExtracted();

  const words = t({
    description: "On a student's Today when nothing is left to do.",
    message: "All done",
  });

  return (
    <div className="flex flex-col items-center">
      <h2 className="sr-only">{words}</h2>
      <BigPicture words={words}>
        <span aria-hidden="true" className="flex w-4/5 items-end justify-center">
          {TEAM_BUDDIES.map((kind, index) => (
            <TeamBuddy className="-me-1 h-auto w-1/5" isHappy key={kind} team={index} />
          ))}
          <LessonPicture className="w-1/4" picture={getKindPicture("goal")} size={SMALL * 2} />
        </span>
      </BigPicture>
    </div>
  );
}

function listThings({
  day: { catchUp, due, next, replies, tests, top },
  events,
  languages,
}: {
  day: Day;
  events: readonly SchoolEvent[];
  languages: readonly string[];
}): Thing[] {
  const items = [
    ...(top ? [top] : []),
    ...(catchUp ?? []).flatMap((missed) => missed.items),
    ...due,
    ...next,
    ...replies,
    ...tests,
  ];

  return [
    ...items.map((item) => ({
      item: item.isOpen ? item : null,
      key: item.key,
      picture: item.hasWords ? getKindPicture("message") : getItemPicture({ item, languages }),
      title: item.title,
    })),
    ...events.map(({ day, title }) => ({
      item: null,
      key: `${day}-${title}`,
      picture: getKindPicture("plan"),
      title,
    })),
  ];
}

/**
 * Today for a child who doesn't read yet: one picture and its play button, and the next ones small. A press on a small
 * one says its name and makes it the big one, so nothing starts by surprise.
 */
export function YoungDay({
  day,
  events,
  languages,
}: {
  day: Day;
  events: readonly SchoolEvent[];
  languages: readonly string[];
}) {
  const locale = useAppLocale();
  const { play } = useReadAloud();
  const things = listThings({ day, events, languages }).slice(0, MOST);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const current = things.find(({ key }) => key === pickedKey) ?? things[0];

  if (!current) {
    return <AllDone />;
  }

  const { item, picture, title } = current;

  return (
    <div className="flex flex-col items-center gap-8">
      <h2 aria-live="polite" className="sr-only">
        {title}
      </h2>
      <div className="flex w-full flex-col items-center justify-center gap-7 sm:flex-row sm:gap-12">
        <BigPicture words={title}>
          <LessonPicture className="size-3/5" picture={picture} size={LARGE} />
        </BigPicture>
        {item && <PlayButton item={item} key={item.key} />}
      </div>
      {things.length > 1 && (
        <ul className="flex justify-center gap-4 sm:gap-6">
          {things
            .filter(({ key }) => key !== current.key)
            .map((thing) => (
              <li key={thing.key}>
                <button
                  aria-label={thing.title}
                  className="bg-muted/70 press focus-visible:ring-ring/50 grid size-20 place-items-center rounded-2xl outline-none focus-visible:ring-[3px] sm:size-28 sm:rounded-3xl"
                  onClick={() => {
                    setPickedKey(thing.key);
                    void play({ language: locale, lines: [thing.title] });
                  }}
                  type="button"
                >
                  <LessonPicture className="size-3/5" picture={thing.picture} size={SMALL} />
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
