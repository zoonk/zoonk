import { cn } from "@zoonk/ui/lib/utils";

const WAVE_PATH =
  "M2 11v6 M6 8v12 M10 4v20 M14 9v10 M18 2v24 M22 6v16 M26 10v8 M30 5v18 M34 1v26 M38 8v12 M42 11v6 M46 6v16 M50 3v22 M54 9v10 M58 7v14 M62 10v8 M66 5v18 M70 2v24 M74 8v12 M78 11v6";

export function Wave({
  className,
  tone = "text-foreground/45",
}: {
  className?: string;
  tone?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-7 w-20 shrink-0", tone, className)}
      fill="none"
      preserveAspectRatio="none"
      viewBox="0 0 80 28"
    >
      <path d={WAVE_PATH} stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
    </svg>
  );
}

const LINE_WIDTHS = [
  { width: 94 },
  { width: 88 },
  { width: 96 },
  { width: 70 },
  { width: 91 },
  { width: 84 },
  { width: 58 },
];

export function TextLines({ className, count }: { className?: string; count: number }) {
  return (
    <span className={cn("flex flex-col gap-2.5", className)}>
      {Array.from({ length: count }, (_, line) => (
        <span
          className="bg-surface-3 block h-1.5 rounded-full"
          key={line}
          style={{ width: `${LINE_WIDTHS[line % LINE_WIDTHS.length]?.width ?? 0}%` }}
        />
      ))}
    </span>
  );
}

export const UNKNOWN = "?";
