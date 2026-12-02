import { getAppLocale } from "@/i18n/locale";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";
import { Drawing, Heap } from "./drawing-kit";
import { Mono, WrongMark, getSceneCalendar } from "./scene-kit";

const WORKDAYS = 5;
/** Monday to Friday, counted from Sunday as 0. */
const WORKWEEK = Array.from({ length: WORKDAYS }, (_, index) => index + 1);
const LAST_DAY = WORKDAYS - 1;
const FADE_PER_DAY = 0.22;

const PAPERS = [
  { date: "2026-03-03", marks: [true, true, true, false, true, true], turn: -1.2 },
  { date: "2026-03-17", marks: [true, false, true, false, true, true], turn: 0.8 },
  { date: "2026-04-02", marks: [true, true, true, false, false, true], turn: -0.6 },
];

/** Each line of a paper as a share of its width; the missed one is written out instead. */
const LINE_WIDTHS = [
  { width: 70 },
  { width: 52 },
  { width: 84 },
  { width: 0 },
  { width: 60 },
  { width: 76 },
];

/** Mistake review's pain: three tests weeks apart, and the same miss on each. */
export async function ThreePapers() {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <Drawing className="max-w-136">
      <div className="bg-destructive/10 absolute inset-x-0 top-34.5 h-9 rounded-lg sm:-inset-x-3" />
      <div className="relative grid grid-cols-3 gap-2.5 sm:gap-4">
        {PAPERS.map((paper) => (
          <div
            className="ring-border rounded-xl px-2.5 pt-3 pb-2 ring-1 ring-inset sm:px-4"
            key={paper.date}
            style={{ transform: `rotate(${paper.turn}deg)` }}
          >
            <Mono>
              {formatIsoDate({
                isoDate: paper.date,
                locale,
                role: "row",
                today: paper.date,
                year: "never",
              })}
            </Mono>
            <ul className="mt-2 flex flex-col">
              {paper.marks.map((right, line) => (
                <li
                  className="flex h-9 items-center justify-between gap-2"
                  // oxlint-disable-next-line react/no-array-index-key -- A paper's fixed lines.
                  key={line}
                >
                  {line === 3 ? (
                    <span className="truncate text-xs font-semibold sm:text-sm">
                      {t("% change")}
                    </span>
                  ) : (
                    <span
                      className="bg-surface-3 h-1.5 rounded-full"
                      style={{ width: `${LINE_WIDTHS[line]?.width ?? 0}%` }}
                    />
                  )}
                  {right ? (
                    <DoneMark className="size-3.5 opacity-50" />
                  ) : (
                    <WrongMark className={cn(line === 3 ? "size-4.5" : "size-3.5 opacity-50")} />
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Drawing>
  );
}

/** Spaced review's pain: what you learned on Monday, fading by Friday. */
export async function FadingWords() {
  const [t, calendar] = await Promise.all([getExtracted(), getSceneCalendar()]);
  const days = WORKWEEK.map((weekday) => calendar.day(weekday));

  return (
    <Drawing className="max-w-lg">
      <div className="flex flex-col gap-3">
        {days.map((day, index) => (
          <div className="flex items-center gap-4" key={day}>
            <Mono className="w-10">{day}</Mono>
            <span
              className="ring-border bg-card flex h-12 grow items-center rounded-lg px-4 text-lg font-semibold ring-1 ring-inset"
              style={{ opacity: 1 - index * FADE_PER_DAY }}
            >
              {index < LAST_DAY ? t("Changes in a row multiply") : "…"}
            </span>
          </div>
        ))}
      </div>
    </Drawing>
  );
}

/** Personal tutor's pain: a question asked, and no answer. */
export async function UnansweredQuestion() {
  const [t, calendar] = await Promise.all([getExtracted(), getSceneCalendar()]);

  return (
    <Drawing className="flex max-w-lg flex-col gap-4 py-4">
      <div className="bg-muted flex max-w-[88%] flex-col gap-1 self-end rounded-3xl rounded-br-md px-5 py-4">
        <span className="text-xl leading-7 font-semibold tracking-[-0.02em] sm:text-2xl">
          {t("Why is the answer 4% lower and not the same?")}
        </span>
        <Mono className="self-end">{calendar.time("23:42")}</Mono>
      </div>
      <div className="bg-muted flex max-w-[88%] flex-col gap-1 self-end rounded-3xl rounded-br-md px-5 py-4 opacity-70">
        <span className="text-lg leading-6 font-semibold tracking-[-0.02em]">{t("Anyone?")}</span>
        <Mono className="self-end">{calendar.time("00:10")}</Mono>
      </div>
      <p className="text-muted-foreground mt-6 self-start font-mono text-sm">{t("No replies")}</p>
    </Drawing>
  );
}

/** Mind maps' pain: notes that don't connect. */
export async function ScatteredNotes() {
  const t = await getExtracted();

  const notes = [
    { className: "left-[2%] top-[4%]", text: t("Percent change"), turn: -6 },
    { className: "left-[46%] top-[0%]", text: t("Multipliers?"), turn: 5 },
    { className: "left-[20%] top-[34%]", text: t("Up 20%, down 20%"), turn: 3 },
    { className: "left-[60%] top-[38%]", text: t("Compound interest"), turn: -8 },
    { className: "left-[0%] top-[66%]", text: t("Discounts"), turn: 7 },
    { className: "left-[42%] top-[72%]", text: t("Why lower??"), turn: -4 },
  ];

  return (
    <Drawing className="h-80 sm:h-96">
      {notes.map((note) => (
        <span
          className={cn(
            "bg-card ring-border absolute flex h-20 w-[38%] items-center rounded-lg px-4 text-base font-semibold ring-1 ring-inset sm:h-24 sm:text-lg",
            note.className,
          )}
          key={note.text}
          style={{ transform: `rotate(${note.turn}deg)` }}
        >
          {note.text}
        </span>
      ))}
    </Drawing>
  );
}

/** Nine files in three loose rows, each side hung from its own edge so a long name stays in. */
const FILE_SPOTS = [
  { left: 0, top: 2, turn: -6 },
  { right: 0, top: 0, turn: 4 },
  { left: 28, top: 17, turn: 3 },
  { left: 2, top: 37, turn: 5 },
  { right: 2, top: 33, turn: -5 },
  { left: 22, top: 56, turn: -3 },
  { right: 0, top: 60, turn: 6 },
  { left: 0, top: 80, turn: -4 },
  { right: 12, top: 84, turn: 3 },
];

/** Your own material's pain: files everywhere, none of them a plan. */
export async function FileHeap() {
  const t = await getExtracted();

  return (
    <Drawing>
      <Heap
        className="h-72 sm:h-88"
        spots={FILE_SPOTS}
        words={[
          "syllabus.pdf",
          "lecture-07.pptx",
          "IMG_2041.jpg",
          t("notes-final-FINAL.docx"),
          "lecture-08.pptx",
          "IMG_2042.jpg",
          t("past-exam.pdf"),
          "lecture-09.pptx",
          "IMG_2043.jpg",
        ]}
      />
    </Drawing>
  );
}
