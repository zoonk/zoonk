import { getAppLocale } from "@/i18n/locale";
import { CHIP_CLASS } from "@zoonk/learn/_components/chip";
import { KindMark, type LearnKind } from "@zoonk/learn/_components/kind-tile";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { cn } from "@zoonk/ui/lib/utils";
import { formatTimeOfDay, formatWeekdayName } from "@zoonk/utils/date-format";
import { XIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type CSSProperties, type ReactNode } from "react";

/** A piece of the product as the app draws it, at the size a page shows it. */
export function SceneCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn(SURFACE_CLASS, "min-w-0 overflow-hidden", className)} data-slot="scene">
      {children}
    </div>
  );
}

/** The card's top line: what it is, and a chip saying it's an example. */
export async function SceneHead({ title, trail }: { title: string; trail?: ReactNode }) {
  const t = await getExtracted();

  return (
    <div className="flex items-center gap-2 border-b px-5 py-3.5 sm:px-6">
      <span className="min-w-0 grow truncate text-sm font-semibold">{title}</span>
      {trail ?? <span className={CHIP_CLASS}>{t("Example")}</span>}
    </div>
  );
}

export function SceneBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-5 py-5 sm:px-6", className)}>{children}</div>;
}

export function SceneTitle({ children, trail }: { children: ReactNode; trail?: ReactNode }) {
  return (
    <div className="flex min-h-6 items-center justify-between gap-3">
      <p className="text-sm leading-5 font-semibold tracking-[-0.01em]">{children}</p>
      {trail}
    </div>
  );
}

export function SceneRows({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={cn("flex flex-col", className)}>{children}</ul>;
}

export function SceneRow({
  children,
  className,
  lead,
  muted = false,
  trail,
}: {
  children: ReactNode;
  className?: string;
  lead?: ReactNode;
  muted?: boolean;
  trail?: ReactNode;
}) {
  return (
    <li
      className={cn("flex min-h-11 items-center gap-3 border-b py-2.5 last:border-b-0", className)}
    >
      <span className="flex h-5 w-4 shrink-0 items-center justify-center">{lead}</span>
      <span
        className={cn(
          "min-w-0 grow text-sm leading-5 font-medium",
          muted && "text-muted-foreground font-normal",
        )}
      >
        {children}
      </span>
      {trail}
    </li>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn("text-muted-foreground shrink-0 font-mono text-xs tabular-nums", className)}
    >
      {children}
    </span>
  );
}

/** A number the eye lands on first, with its unit small beside it. */
export function Readout({
  className,
  unit,
  value,
}: {
  className?: string;
  unit?: string;
  value: string;
}) {
  return (
    <span className={cn("text-readout text-4xl", className)}>
      {value}
      {unit && (
        <span className="text-muted-foreground text-[max(0.4em,0.8125rem)] font-medium tracking-[-0.01em]">
          {` ${unit}`}
        </span>
      )}
    </span>
  );
}

export function Kind({ kind }: { kind: LearnKind }) {
  return <KindMark kind={kind} />;
}

export function WrongMark({ className }: { className?: string }) {
  return (
    <XIcon aria-hidden="true" className={cn("text-destructive size-3.5 shrink-0", className)} />
  );
}

/** An empty ring: a row not started yet. */
export function TodoMark() {
  return <span className="border-input size-3 rounded-full border-[1.5px]" />;
}

/** A share of a whole, drawn as the app's meter. `from` and `share` are 0 to 1. */
export function SceneBar({
  className,
  from = 0,
  share,
}: {
  className?: string;
  from?: number;
  share: number;
}) {
  const style: CSSProperties = { left: `${from * 100}%`, width: `${share * 100}%` };

  return (
    <span className={cn("bg-surface-3 rounded-meter relative block h-1.5 w-full", className)}>
      <span className="bg-success rounded-meter absolute inset-y-0" style={style} />
    </span>
  );
}

/** Weekdays and times of day in the page's language, for drawings that show a week or a clock. */
export async function getSceneCalendar() {
  const locale = await getAppLocale();

  return {
    /** `weekday` counts from Sunday, 0. */
    day: (weekday: number) => formatWeekdayName({ locale, weekday, width: "short" }),
    /** Takes a time of day as "19:30", the way the app stores one. */
    time: (time: string) => formatTimeOfDay({ locale, time }),
  };
}
