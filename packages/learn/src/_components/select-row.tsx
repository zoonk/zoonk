"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { ChevronsUpDownIcon } from "lucide-react";
import { useId } from "react";
import { LIST_ROW_INTERACTIVE_CLASS } from "./list-group";

/**
 * A setting as one of a list's rows: its mark and name, the pick at its end, and the whole list of
 * picks a tap away (the platform's own). While the pick saves, the row waits.
 */
export function SelectRow({
  children,
  icon,
  label,
  onChange,
  pending = false,
  shown,
  value,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
  label: string;
  onChange: (value: string) => void;
  pending?: boolean;
  shown: React.ReactNode;
  value: string;
}) {
  const labelId = useId();

  return (
    <div
      aria-busy={pending || undefined}
      className={cn(
        LIST_ROW_INTERACTIVE_CLASS,
        "min-h-11 items-center has-[select:focus-visible]:before:ring-[3px]",
        pending && "opacity-60",
      )}
      data-slot="select-row"
    >
      <span
        aria-hidden="true"
        className="text-muted-foreground flex w-4 shrink-0 justify-center [&_svg]:size-4"
      >
        {icon}
      </span>
      <span className="min-w-0 grow text-sm font-medium" id={labelId}>
        {label}
      </span>
      <span className="flex min-w-0 shrink items-center gap-2 text-end font-mono text-xs tabular-nums">
        <span className="truncate">{shown}</span>
        <ChevronsUpDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      </span>
      <select
        aria-disabled={pending || undefined}
        aria-labelledby={labelId}
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base opacity-0 aria-disabled:pointer-events-none"
        onChange={(event) => {
          if (!pending && event.target.value !== value) {
            onChange(event.target.value);
          }
        }}
        value={value}
      >
        {children}
      </select>
    </div>
  );
}
