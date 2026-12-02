import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { Drawing, Heap, TextLines, UNKNOWN } from "./drawing-kit";
import { ExamCountdown } from "./exam-scenes";
import { SpokenQuestion, getLanguageWords } from "./language-scenes";
import { Mono, Readout } from "./scene-kit";

const SLIDE_COUNT = 5;
const SLIDES = Array.from({ length: SLIDE_COUNT }, (_, index) => index);
const TOP_SLIDE = SLIDE_COUNT - 1;
const MIDDLE_SLIDE = 2;
const SLIDE_STEP_PX = 14;
const SLIDE_TURN_DEG = 2.5;
const WEEK = Array.from({ length: 7 }, (_, index) => index);
const DONE_DAYS = 5;

/** Exam prep's pain: everything on the exam in one heap, and the days counting down. */
export async function ExamHeap() {
  const { exam } = await getExampleSet();

  return (
    <Drawing>
      <Heap words={exam.topics} />
      <div className="mt-6 border-t pt-5">
        <ExamCountdown />
      </div>
    </Drawing>
  );
}

const CARD_SPOTS = [
  { className: "left-0 top-3", turn: -7 },
  { className: "left-[34%] top-0", turn: 5 },
  { className: "left-[68%] top-4", turn: -3 },
];

/** Language learning's pain: the words you know, and the moment someone talks to you. */
export async function FlashcardsAndQuestion() {
  const { cards, language } = await getLanguageWords();

  return (
    <Drawing>
      <div className="relative h-24 sm:h-32">
        {cards.map((card, index) => (
          <span
            className={cn(
              "bg-card ring-border absolute flex h-18 w-[31%] flex-col justify-center rounded-xl px-3 ring-1 ring-inset sm:h-24 sm:px-4.5",
              CARD_SPOTS[index]?.className,
            )}
            key={card.word}
            style={{ transform: `rotate(${CARD_SPOTS[index]?.turn ?? 0}deg)` }}
          >
            <span className="flex items-center justify-between gap-1 text-sm font-semibold tracking-[-0.01em] sm:text-lg">
              <span lang={language}>{card.word}</span>
              <DoneMark className="size-4" />
            </span>
            <span className="text-muted-foreground text-xs sm:text-sm">{card.meaning}</span>
          </span>
        ))}
      </div>
      <div className="mt-9 sm:mt-12">
        <SpokenQuestion />
      </div>
    </Drawing>
  );
}

/** Long course names down the drawing, each side anchored to its own edge so none runs off. */
const COURSE_SPOTS = [
  { left: 0, top: 0, turn: -4 },
  { right: 0, top: 14, turn: 5 },
  { left: 4, top: 31, turn: 3 },
  { right: 2, top: 46, turn: -6 },
  { left: 0, top: 63, turn: -2 },
  { right: 4, top: 80, turn: 4 },
];

/** Career change's pain: every skill the job asks for, at once. */
export async function CareerHeap() {
  const [t, { career }] = await Promise.all([getExtracted(), getExampleSet()]);
  const words = [career.skipped, ...career.topics.map((topic) => topic.title)];

  return (
    <Drawing>
      <Heap className="h-76 sm:h-88" spots={COURSE_SPOTS} words={words} />
      <p className="text-readout mt-6 border-t pt-5 text-4xl">
        {UNKNOWN}
        <span className="text-muted-foreground text-base font-medium tracking-[-0.01em]">{` ${t("Which one first?")}`}</span>
      </p>
    </Drawing>
  );
}

/** Grow your business's pain: ideas tried at random, and a flat line. */
export async function GuessworkChart() {
  const t = await getExtracted();

  const notes = [
    { className: "left-[0%] top-0", text: t("Post every day?"), turn: -5 },
    { className: "left-[36%] top-4", text: t("Run ads?"), turn: 4 },
    { className: "left-[64%] top-0", text: t("Lower my prices?"), turn: -3 },
  ];

  return (
    <Drawing>
      <div className="relative h-20 sm:h-24">
        {notes.map((note) => (
          <span
            className={cn(
              "bg-card ring-border absolute flex h-14 items-center rounded-lg px-3.5 text-sm font-semibold whitespace-nowrap ring-1 ring-inset sm:h-16 sm:text-base",
              note.className,
            )}
            key={note.text}
            style={{ transform: `rotate(${note.turn}deg)` }}
          >
            {note.text}
          </span>
        ))}
      </div>
      <div className="mt-8 border-t pt-5">
        <Readout className="text-5xl" unit={t("new customers this month")} value="0" />
        <div className="mt-6 flex h-28 items-end gap-2">
          {[3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3].map((height, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- A fixed row of weeks.
            <span className="bg-surface-3 flex-1 rounded-sm" key={index} style={{ height }} />
          ))}
        </div>
      </div>
    </Drawing>
  );
}

/** School's pain: a stack of slides, and the exam two weeks away. */
export async function SlideStack() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-lg">
      <div className="relative h-56 sm:h-64">
        {SLIDES.map((slide) => (
          <span
            className="bg-card ring-border absolute inset-x-[8%] flex h-40 flex-col gap-3 rounded-lg p-5 ring-1 ring-inset sm:h-44"
            key={slide}
            style={{
              top: slide * SLIDE_STEP_PX,
              transform: `rotate(${(slide - MIDDLE_SLIDE) * SLIDE_TURN_DEG}deg)`,
            }}
          >
            {slide === TOP_SLIDE && (
              <>
                <span className="text-lg font-semibold">{t("Lecture 12: Eigenvalues")}</span>
                <TextLines count={3} />
              </>
            )}
          </span>
        ))}
      </div>
      <div className="mt-6 flex items-end justify-between border-t pt-5">
        <Readout className="text-5xl" unit={t("days to the exam")} value="14" />
        <Mono>{t("12 lectures")}</Mono>
      </div>
    </Drawing>
  );
}

/** Any subject's pain: week one done, then nothing. */
export async function StalledWeeks() {
  const t = await getExtracted();
  const weeks = [t("Week 1"), t("Week 2"), t("Week 3"), t("Week 4")];

  return (
    <Drawing className="max-w-lg">
      <div className="grid grid-cols-7 gap-1.5">
        {weeks.flatMap((week, row) =>
          WEEK.map((day) => (
            <span
              className={cn(
                "aspect-square rounded-md",
                row === 0 && day < DONE_DAYS ? "bg-success" : "ring-border ring-1 ring-inset",
              )}
              key={`${week}-${day}`}
            />
          )),
        )}
      </div>
      <div className="mt-3 flex justify-between">
        <Mono>{weeks[0]}</Mono>
        <Mono>{weeks[3]}</Mono>
      </div>
    </Drawing>
  );
}
