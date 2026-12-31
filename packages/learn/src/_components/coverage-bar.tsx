"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const PERCENT = 100;

function clampShare(share: number, room = 1): number {
  return Math.min(room, Math.max(0, share));
}

/** Shares are 0 to 1. */
export function CoverageBar({
  className,
  known = 0,
  studied,
}: {
  className?: string;
  known?: number;
  studied: number;
}) {
  const studiedShare = clampShare(studied);
  const knownShare = clampShare(known, 1 - studiedShare);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-surface-3 rounded-meter flex h-1.5 w-full overflow-hidden forced-color-adjust-none",
        className,
      )}
      data-slot="coverage-bar"
    >
      <span className="bg-success h-full" style={{ width: `${studiedShare * PERCENT}%` }} />
      <span
        className="bg-muted-foreground/70 h-full"
        style={{ width: `${knownShare * PERCENT}%` }}
      />
    </span>
  );
}

function Legend({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="text-muted-foreground text-2xs flex items-center gap-3"
      data-slot="coverage-legend"
    >
      {children}
    </span>
  );
}

function LegendItem({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-1.5 rounded-full", className)} />
      {children}
    </span>
  );
}

export function CoverageLegend() {
  const t = useExtracted();

  return (
    <Legend>
      <LegendItem className="bg-success">
        {t({
          description: "[coverage-label] Label for material covered by studying.",
          message: "Studied",
        })}
      </LegendItem>
      <LegendItem className="bg-muted-foreground/70">{t("Already knew")}</LegendItem>
      <LegendItem className="ring-muted-foreground/70 ring-1 ring-inset">{t("New")}</LegendItem>
    </Legend>
  );
}

/** Says what an exam's meters measure where each row leads with another number. */
export function PreparationLegend() {
  const t = useExtracted();

  return (
    <Legend>
      <LegendItem className="bg-success">{t("Your preparation")}</LegendItem>
    </Legend>
  );
}
