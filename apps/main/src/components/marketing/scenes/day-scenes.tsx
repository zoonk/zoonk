import { getMinutesFormatter } from "@/lib/public/public-labels";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { BellIcon, MailIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { getLanguageWords } from "./language-scenes";
import {
  Kind,
  Mono,
  SceneBar,
  SceneBody,
  SceneCard,
  SceneHead,
  SceneRow,
  SceneRows,
  WrongMark,
  getSceneCalendar,
} from "./scene-kit";

const BRAND_NAME = "Zoonk";

const MISSED_DAY_MINUTES = 30;
const REVIEW_MINUTES = 6;
const LESSON_MINUTES = 8;
const STEP_MINUTES = 4;

/** A missed day: what's left comes first, and a choice when it adds up. */
export async function MissedDay() {
  const [t, minutes] = await Promise.all([getExtracted(), getMinutesFormatter()]);

  return (
    <SceneCard>
      <SceneHead title={t("Today")} trail={<Mono>{minutes(MISSED_DAY_MINUTES)}</Mono>} />
      <SceneBody className="py-2">
        <SceneRows>
          <SceneRow lead={<Kind kind="lesson" />} trail={<Mono>{t("From yesterday")}</Mono>}>
            {t("Systems of equations")}
          </SceneRow>
          <SceneRow lead={<Kind kind="review" />} trail={<Mono>{minutes(REVIEW_MINUTES)}</Mono>}>
            {t("Percentages")}
          </SceneRow>
          <SceneRow lead={<Kind kind="lesson" />} trail={<Mono>{minutes(LESSON_MINUTES)}</Mono>}>
            {t("Transitions")}
          </SceneRow>
        </SceneRows>
      </SceneBody>
      <div className="bg-muted/60 border-t px-5 py-4 sm:px-6">
        <p className="text-sm font-semibold">{t("You're 3 days behind")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {[t("Add time"), t("Keep my time"), t("See what changes")].map((choice) => (
            <span
              className="border-input bg-background inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium"
              key={choice}
            >
              {choice}
            </span>
          ))}
        </div>
      </div>
    </SceneCard>
  );
}

/** A lesson's screen: one thing to do, a few minutes in all. */
export async function LessonStep() {
  const [t, minutes] = await Promise.all([getExtracted(), getMinutesFormatter()]);

  return (
    <SceneCard>
      <SceneBody>
        <div className="flex items-center gap-3">
          <span className="grow">
            <SceneBar share={0.45} />
          </span>
          <Mono>{minutes(STEP_MINUTES)}</Mono>
        </div>
        <p className="mt-6 text-lg leading-6 font-semibold tracking-[-0.02em]">
          {t("A price goes up 10%. What do you multiply it by?")}
        </p>
        <ul className="mt-4 grid grid-cols-3 gap-2">
          {["0.1", "1.1", "10"].map((option) => (
            <li
              className={cn(
                "flex h-12 items-center justify-center rounded-xl border font-mono text-base font-medium",
                option === "1.1" && "border-foreground ring-foreground ring-1",
              )}
              key={option}
            >
              {option}
            </li>
          ))}
        </ul>
        <span className="bg-primary text-primary-foreground mt-5 flex h-11 items-center justify-center rounded-lg text-sm font-medium">
          {t("Check")}
        </span>
      </SceneBody>
    </SceneCard>
  );
}

/** A reminder email at the time the learner picked. */
export async function ReminderScene() {
  const [t, calendar] = await Promise.all([getExtracted(), getSceneCalendar()]);

  return (
    <div className="flex flex-col gap-4">
      <SceneCard>
        <SceneBody>
          <div className="flex items-center gap-3">
            <span className="bg-muted flex size-10 items-center justify-center rounded-full">
              <MailIcon aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0 grow">
              <span className="block text-sm font-semibold">{BRAND_NAME}</span>
              <span className="text-muted-foreground block truncate text-sm">
                {t("Your 25 minutes for today are ready")}
              </span>
            </span>
            <Mono>{calendar.time("19:30")}</Mono>
          </div>
        </SceneBody>
      </SceneCard>
      <SceneCard>
        <SceneHead
          title={t("Study reminders")}
          trail={<BellIcon aria-hidden="true" className="size-4" />}
        />
        <SceneBody className="py-2">
          <SceneRows>
            <SceneRow trail={<Mono className="text-foreground">{calendar.time("19:30")}</Mono>}>
              {t("Email me at")}
            </SceneRow>
            <SceneRow muted>
              {t("After a week without studying, we stop until you're back.")}
            </SceneRow>
          </SceneRows>
        </SceneBody>
      </SceneCard>
    </div>
  );
}

/** Review on the plan's day: what comes back today, and when it comes back next. */
export async function ReviewToday({ rows }: { rows?: readonly [string, string, string] }) {
  const [t, minutes] = await Promise.all([getExtracted(), getMinutesFormatter()]);

  const [first, second, third] = rows ?? [
    t("Changes in a row multiply"),
    t("Discounts and markups"),
    t("Percent of a percent"),
  ];

  return (
    <SceneCard>
      <SceneHead title={t("Review")} trail={<Mono>{minutes(REVIEW_MINUTES)}</Mono>} />
      <SceneBody className="py-2">
        <SceneRows>
          <SceneRow lead={<Kind kind="review" />} trail={<Mono>{t("Last seen 2 weeks ago")}</Mono>}>
            {first}
          </SceneRow>
          <SceneRow lead={<Kind kind="review" />} trail={<Mono>{t("Last seen 4 days ago")}</Mono>}>
            {second}
          </SceneRow>
          <SceneRow lead={<Kind kind="review" />} trail={<Mono>{t("Missed yesterday")}</Mono>}>
            {third}
          </SceneRow>
        </SceneRows>
      </SceneBody>
    </SceneCard>
  );
}

type ReviewDot = { label: string; missed?: boolean; spot: number };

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
                dot.missed ? "bg-destructive" : "bg-success",
              )}
            >
              {dot.missed ? (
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

/** Two words' reviews: one spreads from days to months, the other comes back sooner after a miss. */
export async function ReviewTimeline({
  items,
}: {
  items?: readonly { meaning: string; word: string }[];
}) {
  const [t, { words }] = await Promise.all([getExtracted(), getLanguageWords()]);
  const [first, second] = items ?? words;
  const today = t("Today");

  return (
    <SceneCard>
      <SceneHead title={t("Review")} />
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
                { label: t("3 days"), missed: true, spot: 20 },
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
    </SceneCard>
  );
}
