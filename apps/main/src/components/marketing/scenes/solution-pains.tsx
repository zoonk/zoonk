import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { Drawing, Heap, TextLines, UNKNOWN } from "./drawing-kit";
import { ExamCountdown } from "./exam-scenes";
import { SpokenQuestion, getLanguageWords } from "./language-scenes";
import { Mono } from "./scene-kit";

const SLIDE_COUNT = 5;
const SLIDES = Array.from({ length: SLIDE_COUNT }, (_, index) => index);
const TOP_SLIDE = SLIDE_COUNT - 1;
const MIDDLE_SLIDE = 2;
const SLIDE_STEP_PX = 14;
const SLIDE_TURN_DEG = 2.5;
const WEEK = Array.from({ length: 7 }, (_, index) => index);
const DONE_DAYS = 5;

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

export async function FlashcardsAndQuestion() {
  const { cards, language } = await getLanguageWords();

  return (
    <Drawing>
      <div className="relative h-24 sm:h-32">
        {cards.map((card, index) => (
          <span
            className={cn(
              "bg-card ring-border absolute flex h-18 w-[31%] flex-col justify-center gap-0.5 rounded-xl px-2.5 ring-1 ring-inset sm:h-24 sm:px-4.5",
              CARD_SPOTS[index]?.className,
            )}
            key={card.word}
            style={{ transform: `rotate(${CARD_SPOTS[index]?.turn ?? 0}deg)` }}
          >
            <span
              className="truncate text-sm font-semibold tracking-[-0.01em] sm:text-lg"
              lang={language}
            >
              {card.word}
            </span>
            <span className="text-muted-foreground flex items-center justify-between gap-1 text-xs sm:text-sm">
              <span className="truncate">{card.meaning}</span>
              <DoneMark className="size-3.5 shrink-0 sm:size-4" />
            </span>
          </span>
        ))}
      </div>
      <div className="mt-9 sm:mt-12">
        <SpokenQuestion />
      </div>
    </Drawing>
  );
}

const COURSE_SPOTS = [
  { left: 0, top: 0, turn: -4 },
  { right: 0, top: 14, turn: 5 },
  { left: 4, top: 31, turn: 3 },
  { right: 2, top: 46, turn: -6 },
  { left: 0, top: 63, turn: -2 },
  { right: 4, top: 80, turn: 4 },
];

export async function CareerHeap() {
  const [t, { career }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);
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

export async function GuessworkChart() {
  const t = await getExtracted("marketing");

  const notes = [
    { className: "left-[0%] top-0", text: t("Post every day?"), turn: -5 },
    { className: "left-[33%] top-4", text: t("Run ads?"), turn: 4 },
    { className: "left-[66%] top-0", text: t("Lower my prices?"), turn: -3 },
  ];

  return (
    <Drawing>
      <div className="relative h-24">
        {notes.map((note) => (
          <span
            className={cn(
              "bg-card ring-border absolute flex min-h-14 w-[34%] items-center rounded-lg px-3 py-2 text-sm leading-tight font-semibold ring-1 ring-inset sm:min-h-16 sm:px-3.5 sm:text-base",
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
        <BigQuantity className="text-5xl">
          {t({
            description:
              "A small business's count of new customers this month: the number drawn large.",
            message:
              "{count, plural, =0 {# new customers this month} one {# new customer this month} other {# new customers this month}}",
            values: { count: 0 },
          })}
        </BigQuantity>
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

export async function SlideStack() {
  const t = await getExtracted("marketing");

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
        <BigQuantity className="text-5xl">
          {t({
            description: "The days until a student's exam: the number drawn large.",
            message: "{days, plural, one {# day to the exam} other {# days to the exam}}",
            values: { days: 14 },
          })}
        </BigQuantity>
        <Mono>{t("12 lectures")}</Mono>
      </div>
    </Drawing>
  );
}

export async function StalledWeeks() {
  const t = await getExtracted("marketing");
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
