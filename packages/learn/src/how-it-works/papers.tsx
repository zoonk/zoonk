import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Scribble } from "./paper-desk";

/*
 * The usual ways of studying, in ink: what lies on the school paper under our own screens, in the
 * app and on the public pages. Mostly strokes, so they need no words in any language.
 */

export const LINE_WIDTHS = [72, 54, 80, 46, 66, 58, 74, 40, 62];

export const ANSWERS = [58, 44, 66] as const;
const MISSED = 0;
export const RIGHT = 1;

const NO_SUBJECTS: readonly string[] = [];

/** Everything an exam covers, as its official document lists it; only lines while nobody has read it. */
export function NoticePaper({ subjects = NO_SUBJECTS }: { subjects?: readonly string[] }) {
  const t = useExtracted();

  return (
    <div className="leading-[1.75em]">
      <p className="text-[1.05em] font-bold">
        {t({
          description:
            "The heading of a drawn exam document: what candidates call the official document that announces an exam and says what's on it (in Brazil, the “edital”).",
          message: "Official guide",
        })}
      </p>
      {subjects.length > 0
        ? subjects.map((name, index) => (
            <p className="truncate" key={name}>
              {index + 1}. {name}
            </p>
          ))
        : LINE_WIDTHS.map((width) => (
            <span className="flex h-[1.75em] items-center" key={width}>
              <Scribble width={width} />
            </span>
          ))}
    </div>
  );
}

/** Left and top in `em`, then the tilt: open tabs piled as they come. */
const TABS = [
  { left: 0, tilt: -5, top: 0.2 },
  { left: 5.4, tilt: 4, top: 1.1 },
  { left: 1.3, tilt: 2, top: 3.4 },
  { left: 6.6, tilt: -3, top: 5 },
  { left: 0.4, tilt: -2, top: 7.2 },
  { left: 5.2, tilt: 5, top: 8.9 },
] as const;

export function TabPaper() {
  return (
    <div className="relative">
      {TABS.map(({ left, tilt, top }) => (
        <div
          className="bg-(--school-sheet) absolute w-[10.5em] rounded-[0.5em] border-[0.12em] border-current"
          key={`${left}-${top}`}
          style={{ left: `${left}em`, rotate: `${tilt}deg`, top: `${top}em` }}
        >
          <div className="flex items-center gap-[0.35em] border-b-[0.12em] border-current px-[0.6em] py-[0.4em]">
            <span className="size-[0.55em] rounded-full border-[0.12em] border-current" />
            <Scribble width={56} />
          </div>
          <div className="flex flex-col gap-[0.5em] p-[0.65em]">
            <Scribble width={88} />
            <Scribble width={62} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A language course's first words, in the learner's own language. */
export function WordListPaper() {
  const t = useExtracted();

  const words = [
    t({ description: "[beginner-word] One of a language course's first words.", message: "apple" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "boy" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "cat" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "milk" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "bread" }),
    t({ description: "[beginner-word] One of a language course's first words.", message: "girl" }),
  ];

  return (
    <div className="leading-[1.75em]">
      <p className="text-[1.05em] font-bold">{t("Lesson 1")}</p>
      {words.map((word, index) => (
        <p key={word}>
          {index + 1}. {word}
        </p>
      ))}
    </div>
  );
}

export function VideoPaper() {
  return (
    <div className="bg-(--school-sheet) w-[14.5em] max-w-full rounded-[0.7em] border-[0.14em] border-current">
      <div className="grid h-[7.6em] place-items-center">
        <svg className="size-[3em]" viewBox="0 0 24 24">
          <circle cx="12" cy="12" fill="none" r="10.6" stroke="currentColor" strokeWidth="1.1" />
          <path d="M9.8 7.9v8.2l6.5-4.1z" fill="currentColor" />
        </svg>
      </div>
      <div className="flex items-center gap-[0.6em] px-[0.8em] pb-[0.7em]">
        <span className="relative h-[0.14em] flex-1 bg-current">
          <span className="absolute start-0 top-1/2 size-[0.6em] -translate-y-1/2 rounded-full bg-(--school-pen)" />
        </span>
        <span className="font-mono text-[0.8em] leading-none">52:10</span>
      </div>
    </div>
  );
}

const WORD_TILES = [58, 72, 46, 64] as const;
const PICKED = 1;

export function TilesPaper() {
  return (
    <div className="grid w-[15em] max-w-full grid-cols-2 gap-[0.8em]">
      {WORD_TILES.map((width, index) => (
        <div
          className={cn(
            "bg-(--school-sheet) relative grid h-[4.6em] place-items-center rounded-[0.7em] border-[0.13em] border-current px-[1em]",
            index === PICKED && "border-(--school-pen) border-[0.2em]",
          )}
          key={width}
        >
          <Scribble width={width} />
          {index === PICKED && (
            <svg
              className="absolute end-[-0.5em] top-[-0.7em] size-[1.9em] text-(--school-pen)"
              viewBox="0 0 24 24"
            >
              <path
                d="M4 13.5l5 5L21 5"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3.2"
              />
            </svg>
          )}
        </div>
      ))}
    </div>
  );
}

export function MissedPaper() {
  return (
    <div className="w-[16em] max-w-full">
      <div className="flex flex-col gap-[0.65em]">
        <Scribble width={96} />
        <Scribble width={68} />
      </div>
      <div className="mt-[1.4em] flex flex-col gap-[0.95em]">
        {ANSWERS.map((width, index) => (
          <div className="relative flex items-center gap-[0.7em]" key={width}>
            <span className="size-[1.05em] shrink-0 rounded-full border-[0.13em] border-current" />
            <Scribble width={width} />
            {index === MISSED && (
              <svg
                className="absolute start-[-0.45em] size-[2em] text-(--school-pen)"
                viewBox="0 0 24 24"
              >
                <path
                  d="M4 4.5l16 15M19.5 4L4.5 20"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="3"
                />
              </svg>
            )}
            {index === RIGHT && (
              <span className="absolute start-[-0.5em] h-[1.9em] w-[72%] rounded-[50%] border-[0.16em] border-(--school-pen)" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const LIST = [62, 48, 70, 40, 56, 66, 44] as const;
/** How much of each written word is still there by the week's end. */
const LEFT = [0.9, 0.62, 0.42, 0.28, 0.18, 0.1, 0.06] as const;

export function FadingPaper() {
  return (
    <div>
      {LIST.map((width, index) => (
        <span
          className="flex h-[1.75em] items-center"
          key={width}
          style={{ opacity: LEFT[index] }}
        >
          <Scribble className="opacity-90" width={width} />
        </span>
      ))}
    </div>
  );
}

const LATE = [56, 68, 47, 62, 52, 72, 44] as const;
const WEEK = LATE.length;
/** A timetable's week nobody studied: every day still has its box to tick. */
export function BacklogPaper() {
  const t = useExtracted();

  return (
    <div>
      <p className="w-fit -rotate-2 border-b-[0.16em] border-(--school-pen) pb-[0.1em] text-[1.5em] leading-[1.2em] font-bold text-(--school-pen)">
        {t({
          description:
            "Written in red pen over a drawn timetable of a week nobody studied: how many lessons are late. As short as it can be.",
          message: "{count, plural, one {# lesson behind} other {# lessons behind}}",
          values: { count: WEEK },
        })}
      </p>
      <div className="mt-[0.95em]">
        {LATE.map((width) => (
          <span className="flex h-[1.75em] items-center gap-[0.8em]" key={width}>
            <span className="size-[1em] shrink-0 rounded-[0.2em] border-[0.13em] border-current" />
            <Scribble width={width} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** A question posted in a course's forum, late, with nobody around. */
export function NightPaper() {
  const t = useExtracted();

  return (
    <div>
      <p className="text-[2.9em] leading-none font-bold tracking-tight tabular-nums">
        {t({
          description:
            "A clock late at night, when nobody is around to answer a question. Write the time the way your language does.",
          message: "11:07 pm",
        })}
      </p>
      <p className="bg-(--school-sheet) mt-[0.9em] w-fit rounded-[0.5em] border-[0.12em] border-current px-[0.8em] py-[0.5em] leading-[1.3em]">
        {t({
          description:
            "On a drawing of a question somebody posted in a course's forum, hours ago, with no answer yet.",
          message: "Waiting for a reply…",
        })}
      </p>
    </div>
  );
}

const DAYS = { columns: 10, rows: 7 } as const;

/** An app's wall of checked days, which counts coming back and nothing else. */
export function DaysPaper({ count }: { count: number }) {
  const t = useExtracted();

  return (
    <div>
      <p className="flex items-baseline gap-[0.3em] leading-none">
        <span className="text-[3.6em] font-bold tracking-tight tabular-nums">{count}</span>
        <span className="text-[1.15em] font-bold">
          {t({
            description:
              "After a big number, on a drawing of an app's wall of checked days: how many days in a row somebody opened it. Without the number.",
            message: "days in a row",
          })}
        </span>
      </p>
      <div className="mt-[1.1em] grid grid-cols-10 gap-[0.35em]">
        {Array.from({ length: DAYS.columns * DAYS.rows }, (_, day) => (
          <span
            className="grid aspect-square place-items-center rounded-[0.3em] border-[0.1em] border-current"
            // oxlint-disable-next-line react/no-array-index-key -- A wall's days are positions.
            key={day}
          >
            <svg className="size-[78%]" viewBox="0 0 24 24">
              <path
                d="M4.5 12.5l5 5L20 6.5"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3.4"
              />
            </svg>
          </span>
        ))}
      </div>
    </div>
  );
}

/** How far somebody got in each course they started. */
const STARTED = [
  { share: 34, width: 74 },
  { share: 12, width: 58 },
  { share: 7, width: 82 },
  { share: 3, width: 50 },
  { share: 0, width: 66 },
] as const;

/** A shelf of courses begun and left. */
export function CoursesPaper() {
  return (
    <div className="flex flex-col gap-[0.85em]">
      {STARTED.map(({ share, width }) => (
        <div
          className="bg-(--school-sheet) flex items-center gap-[0.9em] rounded-[0.6em] border-[0.12em] border-current p-[0.7em]"
          key={share}
        >
          <span className="grid h-[2.6em] w-[3.9em] shrink-0 place-items-center rounded-[0.35em] border-[0.12em] border-current">
            <svg className="size-[1.2em]" viewBox="0 0 24 24">
              <path d="M7 4.5v15l12-7.5z" fill="currentColor" />
            </svg>
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-[0.6em]">
            <Scribble width={width} />
            <span className="h-[0.4em] overflow-hidden rounded-full border-[0.08em] border-current">
              <span
                className="block h-full bg-(--school-pen)"
                style={{ width: `${share}%` }}
              />
            </span>
          </span>
          <span className="w-[2.4em] text-end text-[0.9em] font-semibold tabular-nums">
            {share}%
          </span>
        </div>
      ))}
    </div>
  );
}
