import { ProductWindow } from "@/components/public/product-window";
import { BRAND_NAME } from "@/lib/brand";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { type LearnKind } from "@zoonk/learn/_components/kind-tile";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { BellIcon, MailIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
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

const MISSED_DAY_MINUTES = 30;
const REVIEW_MINUTES = 6;
const LESSON_MINUTES = 8;
const CAREER_MISSED_TOPICS = 3;

type MissedRow = { kind: LearnKind; minutes: number; title: string };

async function getMissedRows(plan: "career" | "exam"): Promise<MissedRow[]> {
  const { career, exam } = await getExampleSet();

  if (plan === "exam") {
    return exam.day.slice(1);
  }

  return career.topics
    .slice(0, CAREER_MISSED_TOPICS)
    .map(({ title }) => ({ kind: "lesson", minutes: LESSON_MINUTES, title }));
}

export async function MissedDay({ plan }: { plan: "career" | "exam" }) {
  const [t, minutes, rows] = await Promise.all([
    getExtracted("marketing"),
    getMinutesFormatter(),
    getMissedRows(plan),
  ]);

  return (
    <ProductWindow>
      <SceneHead title={t("Today")} trail={<Mono>{minutes(MISSED_DAY_MINUTES)}</Mono>} />
      <SceneBody className="py-2">
        <SceneRows>
          {rows.map((row, index) => (
            <SceneRow
              key={row.title}
              lead={<Kind kind={row.kind} />}
              trail={<Mono>{index === 0 ? t("From yesterday") : minutes(row.minutes)}</Mono>}
            >
              {row.title}
            </SceneRow>
          ))}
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
    </ProductWindow>
  );
}

export async function ReminderScene() {
  const [t, calendar] = await Promise.all([getExtracted("marketing"), getSceneCalendar()]);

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
                {t("Your 25 minutes for today are ready")}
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
              {t("Email me at")}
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

  const lastSeen = [t("Last seen 2 weeks ago"), t("Last seen 4 days ago"), t("Missed yesterday")];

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
    </ProductWindow>
  );
}
