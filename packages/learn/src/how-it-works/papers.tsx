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

const WORD_TILES = [58, 72, 46, 64] as const;
const PICKED = 1;

export function TilesPaper() {
  return (
    <div className="grid w-[15em] max-w-full grid-cols-2 gap-[0.8em]">
      {WORD_TILES.map((width, index) => (
        <div
          className={cn(
            "relative grid h-[4.6em] place-items-center rounded-[0.7em] border-[0.13em] border-current bg-(--school-sheet) px-[1em]",
            index === PICKED && "border-[0.2em] border-(--school-pen)",
          )}
          key={width}
        >
          <Scribble width={width} />
          {index === PICKED && (
            <svg
              className="absolute inset-e-[-0.5em] top-[-0.7em] size-[1.9em] text-(--school-pen)"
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
                className="absolute inset-s-[-0.45em] size-[2em] text-(--school-pen)"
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
              <span className="absolute inset-s-[-0.5em] h-[1.9em] w-[72%] rounded-[50%] border-[0.16em] border-(--school-pen)" />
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
        <span className="flex h-[1.75em] items-center" key={width} style={{ opacity: LEFT[index] }}>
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
      <p className="mt-[0.9em] w-fit rounded-[0.5em] border-[0.12em] border-current bg-(--school-sheet) px-[0.8em] py-[0.5em] leading-[1.3em]">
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
