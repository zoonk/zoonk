import { type FeatureSlug } from "@/lib/public/marketing-pages";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { VerdictBarFix, VerdictBarStruck } from "@zoonk/learn/_components/verdict-bar";
import { TricksterArt } from "@zoonk/learn/checkpoints/trickster-art";
import { TricksterShieldPlates } from "@zoonk/learn/checkpoints/trickster-shield";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowRightIcon, AwardIcon, BellIcon, FastForwardIcon, RotateCcwIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { TextLines, UNKNOWN, Wave } from "./scenes/drawing-kit";
import { WrongMark, getSceneCalendar } from "./scenes/scene-kit";

const REVIEW_DOTS = [{ left: 0 }, { left: 14 }, { left: 36 }, { left: 76 }];
const WEEKLY_TO_WIN = 4;
const WEEKLY_BROKEN = 3;

function Parts({ done, now = 1, total }: { done: number; now?: number; total: number }) {
  return (
    <span className="flex h-1.5 w-full max-w-40 gap-0.5">
      {Array.from({ length: total }, (_, index) => (
        <span
          className={cn(
            "rounded-meter h-full flex-1",
            index < done && "bg-success",
            index >= done && index < done + now && "ring-success ring-[1.5px] ring-inset",
            index >= done + now && "bg-surface-3",
          )}
          key={index}
        />
      ))}
    </span>
  );
}

function Ring({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "bg-card flex size-9 items-center justify-center rounded-full ring-[1.5px] ring-inset",
        className,
      )}
    >
      {children}
    </span>
  );
}

function Dot() {
  return (
    <span className="bg-success flex size-5 items-center justify-center rounded-full">
      <DoneMark className="size-3 text-white" />
    </span>
  );
}

function MindMapMini() {
  return (
    <svg aria-hidden="true" className="h-12 w-36" viewBox="0 0 144 48">
      <g className="stroke-border" strokeWidth="1.5">
        <line x1="72" x2="20" y1="24" y2="6" />
        <line x1="72" x2="28" y1="24" y2="42" />
        <line x1="72" x2="118" y1="24" y2="10" />
        <line x1="72" x2="126" y1="24" y2="40" />
      </g>
      <g className="fill-surface-3">
        <circle cx="20" cy="6" r="4" />
        <circle cx="28" cy="42" r="4" />
        <circle cx="118" cy="10" r="4" />
        <circle cx="126" cy="40" r="4" />
      </g>
      <circle className="fill-kind-mind-map" cx="72" cy="24" r="8" />
    </svg>
  );
}

export async function FeatureMini({ slug }: { slug: FeatureSlug }) {
  const [t, calendar] = await Promise.all([getExtracted("marketing"), getSceneCalendar()]);

  switch (slug) {
    case "study-plan":
      return (
        <span className="flex flex-col gap-3">
          <BigQuantity className="text-3xl">
            {t({
              description:
                "A study plan's time for today, such as “25 min today”: the number drawn large.",
              message: "{minutes, plural, one {# min today} other {# min today}}",
              values: { minutes: 25 },
            })}
          </BigQuantity>
          <Parts done={1} total={6} />
        </span>
      );
    case "short-lessons":
      return (
        <span className="flex flex-col gap-3">
          <BigQuantity className="text-3xl">
            {t({
              description:
                "How long a short lesson takes, such as “3 min”: the number drawn large.",
              message: "{minutes, plural, one {# min} other {# min}}",
              values: { minutes: 3 },
            })}
          </BigQuantity>
          <Parts done={3} total={8} />
        </span>
      );
    case "skip-what-you-know":
      return (
        <span className="flex w-full max-w-40 flex-col gap-2.5">
          {[0, 1].map((row) => (
            <span className="flex items-center gap-2" key={row}>
              <FastForwardIcon
                aria-hidden="true"
                className="text-muted-foreground size-3 fill-current"
              />
              <span className="bg-surface-3 h-1.5 flex-1 rounded-full" />
            </span>
          ))}
          <span className="flex items-center gap-2">
            <span className="ring-success size-3 rounded-full ring-[1.5px] ring-inset" />
            <span className="bg-foreground h-1.5 flex-1 rounded-full" />
          </span>
        </span>
      );
    case "study-reminders":
      return (
        <span className="bg-card ring-border inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium ring-1 ring-inset">
          <BellIcon aria-hidden="true" className="size-3.5" />
          {t("Time to study")}
          <span className="text-muted-foreground font-mono">{calendar.time("19:30")}</span>
        </span>
      );
    case "mistake-review":
      return (
        <span className="flex items-center gap-3">
          <Ring className="ring-destructive/60">
            <WrongMark className="size-4" />
          </Ring>
          <span className="bg-border h-px w-5" />
          <Ring className="ring-warning/60">
            <RotateCcwIcon aria-hidden="true" className="text-kind-review size-4" />
          </Ring>
          <span className="bg-border h-px w-5" />
          <span className="bg-success flex size-9 items-center justify-center rounded-full">
            <DoneMark className="size-4 text-white" />
          </span>
        </span>
      );
    case "spaced-review":
      return (
        <span className="relative flex h-5 w-full max-w-64 items-center">
          <span className="bg-border absolute inset-x-0 h-px" />
          {REVIEW_DOTS.map(({ left }) => (
            <span className="absolute" key={left} style={{ left: `${left}%` }}>
              <Dot />
            </span>
          ))}
        </span>
      );
    case "personal-tutor":
      return (
        <span className="bg-muted inline-flex rounded-2xl rounded-bl-md px-3.5 py-2 text-sm font-medium">
          {t("Why not 4% higher?")}
        </span>
      );
    case "mind-maps":
      return <MindMapMini />;
    case "your-own-material":
      return (
        <span className="flex items-center gap-3">
          <span className="bg-card ring-border flex h-12 w-10 flex-col justify-center rounded-md px-2 ring-1 ring-inset">
            <TextLines className="gap-1.5" count={3} />
          </span>
          <ArrowRightIcon aria-hidden="true" className="text-muted-foreground size-4" />
          <span className="flex w-20 flex-col gap-1.5">
            <Parts done={2} total={5} />
            <span className="bg-surface-3 h-1.5 w-3/4 rounded-full" />
          </span>
        </span>
      );
    case "mock-exams":
      return (
        <span className="flex w-full max-w-48 flex-col gap-3">
          <span className="text-readout text-3xl">{`${UNKNOWN}–${UNKNOWN}`}</span>
          <span className="bg-surface-3 rounded-meter relative block h-1.5 w-full">
            <span className="bg-success rounded-meter absolute inset-y-0 left-[62%] w-[10%]" />
          </span>
        </span>
      );
    case "conversation-practice":
      return <Wave className="h-9 w-24" tone="text-kind-conversation" />;
    case "writing-feedback":
      return (
        <span className="text-base font-semibold">
          <VerdictBarStruck>{t("affect")}</VerdictBarStruck>{" "}
          <VerdictBarFix>{t("effect")}</VerdictBarFix>
        </span>
      );
    case "challenges":
      return (
        <span className="flex items-center gap-3">
          <TricksterArt className="size-12 sm:size-12" />
          <span className="w-24">
            <TricksterShieldPlates broken={WEEKLY_BROKEN} segments={WEEKLY_TO_WIN} />
          </span>
        </span>
      );
    case "certificates":
      return (
        <span className="bg-card ring-border flex h-12 w-16 flex-col items-center justify-center gap-1 rounded-md ring-1 ring-inset">
          <AwardIcon aria-hidden="true" className="text-warning size-4" />
          <span className="bg-surface-3 h-1 w-8 rounded-full" />
        </span>
      );
    default:
      return null;
  }
}
