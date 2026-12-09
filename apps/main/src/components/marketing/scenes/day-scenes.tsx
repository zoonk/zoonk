import { ProductWindow } from "@/components/public/product-window";
import { getAppLocale } from "@/i18n/locale";
import { BRAND_NAME } from "@/lib/brand";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { type LineStop, StopsLine } from "@zoonk/learn/_components/stops-line";
import { WEEK_DAY_CLASS, WEEK_ROW_CLASS, WeekDayRing } from "@zoonk/learn/_components/week-row";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { formatWeekdayName } from "@zoonk/utils/date-format";
import { BellIcon, MailIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { EXAMPLE_LESSON_MINUTES, EXAMPLE_PRACTICE_MINUTES } from "../example-lessons";
import { getLanguageWords } from "./language-scenes";
import {
  Kind,
  Mono,
  SceneBody,
  SceneHead,
  SceneRow,
  SceneRows,
  WrongMark,
  getSceneCalendar,
} from "./scene-kit";

const REVIEW_MINUTES = 6;

/** Monday first: an example week studied on three days, today a Friday. */
const WEEK = [
  { studied: true, weekday: 1 },
  { studied: true, weekday: 2 },
  { studied: false, weekday: 3 },
  { studied: true, weekday: 4 },
  { isToday: true, studied: false, weekday: 5 },
  { studied: false, weekday: 6 },
  { studied: false, weekday: 0 },
];

const DAYS_STUDIED = WEEK.filter((day) => day.studied).length;

async function getNextLesson(plan: "career" | "exam") {
  const { career, exam } = await getExampleSet();

  return plan === "exam"
    ? { goal: exam.headline, title: exam.lessons.titles[1] }
    : { goal: career.name, title: career.topics[0].title };
}

/** A week studied on some of its days, and the next lesson where the learner left it. */
export async function WeekScene({ plan }: { plan: "career" | "exam" }) {
  const [t, locale, minutes, next] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getMinutesFormatter(),
    getNextLesson(plan),
  ]);

  return (
    <ProductWindow>
      <SceneHead title={next.goal} />
      <SceneBody>
        <BigQuantity className="text-4xl">
          {t({
            description: "How many days of this week someone studied: the number drawn large.",
            message: "{count, plural, one {# day this week} other {# days this week}}",
            values: { count: DAYS_STUDIED },
          })}
        </BigQuantity>
        <div aria-hidden="true" className={cn(WEEK_ROW_CLASS, "mt-6")}>
          {WEEK.map(({ isToday = false, studied, weekday }) => (
            <span className={WEEK_DAY_CLASS} key={weekday}>
              <WeekDayRing isToday={isToday} studied={studied} />
              <Mono className={cn(isToday && "text-foreground font-medium")}>
                {formatWeekdayName({ locale, weekday, width: "narrow" })}
              </Mono>
            </span>
          ))}
        </div>
        <SceneRows className="mt-5 border-t pt-1">
          <SceneRow
            lead={<Kind kind="lesson" />}
            trail={<Mono>{minutes(EXAMPLE_LESSON_MINUTES)}</Mono>}
          >
            {next.title}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

const LESSONS_DONE: readonly LineStop[] = [
  { kind: "lesson", state: "done" },
  { kind: "lesson", state: "done" },
  { kind: "lesson", state: "done" },
  { kind: "practice", state: "next" },
];

/** The few lessons a plan gives at once, done, and the short practice that ends them. */
export async function LessonsDoneScene() {
  const [t, minutes, { exam }] = await Promise.all([
    getExtracted("marketing"),
    getMinutesFormatter(),
    getExampleSet(),
  ]);

  const { title, titles } = exam.lessons;

  return (
    <ProductWindow>
      <SceneHead title={title} />
      <SceneBody>
        <div className="px-2 py-3">
          <StopsLine label={t("3 of 4 done")} onward stops={LESSONS_DONE} />
        </div>
        <SceneRows className="mt-4">
          {titles.map((lesson) => (
            <SceneRow key={lesson} lead={<DoneMark className="size-3.5" />} muted>
              {lesson}
            </SceneRow>
          ))}
          <SceneRow
            lead={<Kind kind="practice" />}
            trail={<Mono>{minutes(EXAMPLE_PRACTICE_MINUTES)}</Mono>}
          >
            {t("Practice")}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

export async function ReminderScene() {
  const [t, calendar, next] = await Promise.all([
    getExtracted("marketing"),
    getSceneCalendar(),
    getNextLesson("exam"),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <ProductWindow>
        <SceneBody>
          <div className="flex items-center gap-3">
            <span className="bg-muted flex size-10 items-center justify-center rounded-full">
              <MailIcon aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0 grow">
              <span className="block text-sm font-semibold">{BRAND_NAME}</span>
              <span className="text-muted-foreground block truncate text-sm">
                {t({
                  description:
                    "The subject of a study reminder email. {lesson} is a lesson's title.",
                  message: "Next up: {lesson}",
                  values: { lesson: next.title },
                })}
              </span>
            </span>
            <Mono>{calendar.time("19:30")}</Mono>
          </div>
        </SceneBody>
      </ProductWindow>
      <ProductWindow>
        <SceneHead
          title={t("Study reminders")}
          trail={<BellIcon aria-hidden="true" className="size-4" />}
        />
        <SceneBody className="py-2">
          <SceneRows>
            <SceneRow trail={<Mono className="text-foreground">{calendar.time("19:30")}</Mono>}>
              {t({
                description:
                  "A study reminder's setting: an email goes out every day at the time beside it.",
                message: "Email me every day at",
              })}
            </SceneRow>
            <SceneRow muted>
              {t("After a week without studying, we stop until you're back.")}
            </SceneRow>
          </SceneRows>
        </SceneBody>
      </ProductWindow>
    </div>
  );
}

export async function ReviewToday({ rows }: { rows?: readonly string[] }) {
  const [t, minutes] = await Promise.all([getExtracted("marketing"), getMinutesFormatter()]);

  const titles = rows ?? [
    t("Changes in a row multiply"),
    t("Discounts and markups"),
    t("Percent of a percent"),
  ];

  const lastSeen = [
    t("Last seen 2 weeks ago"),
    t("Last seen 4 days ago"),
    t("A mistake from yesterday"),
  ];

  return (
    <ProductWindow>
      <SceneHead
        title={t({
          description: "[noun] Title or type label for a review activity.",
          message: "Review",
        })}
        trail={<Mono>{minutes(REVIEW_MINUTES)}</Mono>}
      />
      <SceneBody className="py-2">
        <SceneRows>
          {titles.map((title, index) => (
            <SceneRow key={title} lead={<Kind kind="review" />}>
              {title}
              <Mono className="mt-0.5 block font-normal">{lastSeen[index]}</Mono>
            </SceneRow>
          ))}
        </SceneRows>
      </SceneBody>
    </ProductWindow>
  );
}

type ReviewDot = { label: string; wrong?: boolean; spot: number };

function ReviewLane({
  dots,
  meaning,
  word,
}: {
  dots: readonly ReviewDot[];
  meaning: string;
  word: string;
}) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="text-base font-semibold">{word}</span>
        <span className="text-muted-foreground text-sm">{meaning}</span>
      </div>
      <div className="relative mt-3 h-13">
        <span className="bg-border absolute inset-x-0 top-3.5 h-px" />
        {dots.map((dot) => (
          <span
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-2"
            key={`${dot.spot}-${dot.label}`}
            style={{ left: `${dot.spot}%` }}
          >
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full",
                dot.wrong ? "bg-destructive" : "bg-success",
              )}
            >
              {dot.wrong ? (
                <WrongMark className="size-3.5 text-white" />
              ) : (
                <DoneMark className="size-3.5 text-white" />
              )}
            </span>
            <span className="text-muted-foreground font-mono text-[0.6875rem] whitespace-nowrap">
              {dot.label}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export async function ReviewTimeline({
  items,
}: {
  items?: readonly { meaning: string; word: string }[];
}) {
  const [t, { words }] = await Promise.all([getExtracted("marketing"), getLanguageWords()]);
  const [first, second] = items ?? words;
  const today = t("Today");

  return (
    <ProductWindow>
      <SceneHead
        title={t({
          description: "[noun] Title or type label for a review activity.",
          message: "Review",
        })}
      />
      <SceneBody>
        <div className="flex flex-col gap-6">
          {first && (
            <ReviewLane
              dots={[
                { label: today, spot: 5 },
                { label: t("3 days"), spot: 20 },
                { label: t("2 weeks"), spot: 47 },
                { label: t("2 months"), spot: 92 },
              ]}
              meaning={first.meaning}
              word={first.word}
            />
          )}
          {second && (
            <ReviewLane
              dots={[
                { label: today, spot: 5 },
                { label: t("3 days"), spot: 20, wrong: true },
                { label: t("Next day"), spot: 36 },
                { label: t("4 days"), spot: 54 },
                { label: t("2 weeks"), spot: 82 },
              ]}
              meaning={second.meaning}
              word={second.word}
            />
          )}
        </div>
      </SceneBody>
    </ProductWindow>
  );
}
