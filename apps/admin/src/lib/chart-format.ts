import { formatUsd } from "@/lib/ai-format";
import { formatPercent } from "@/lib/format";
import { formatDuration } from "@/lib/format-duration";

export type ChartValueFormat = "duration" | "number" | "percent" | "usd";

export function formatChartValue({
  format,
  value,
}: {
  format: ChartValueFormat;
  value: number | null;
}): string {
  if (value === null) {
    return "No data";
  }

  if (format === "duration") {
    return formatDuration(value);
  }

  if (format === "percent") {
    return formatPercent(value);
  }

  if (format === "usd") {
    return formatUsd(value, "detailed");
  }

  return value.toLocaleString("en", { maximumFractionDigits: 1 });
}

export function formatChartTick({
  compact = false,
  format,
  maximumFractionDigits = 0,
  value,
}: {
  compact?: boolean;
  format: ChartValueFormat;
  maximumFractionDigits?: number;
  value: number;
}): string {
  if (value === 0 && (format === "duration" || format === "percent")) {
    return "0";
  }

  if (format === "duration") {
    return formatDuration(value);
  }

  if (format === "percent") {
    return formatPercent(value);
  }

  if (format === "usd") {
    const digits = maximumFractionDigits > 0 ? Math.max(2, maximumFractionDigits) : 0;

    return value.toLocaleString("en", {
      currency: "USD",
      maximumFractionDigits: digits,
      minimumFractionDigits: Math.min(2, digits),
      notation: compact ? "compact" : "standard",
      style: "currency",
    });
  }

  return value.toLocaleString("en", {
    maximumFractionDigits,
    notation: compact ? "compact" : "standard",
  });
}
