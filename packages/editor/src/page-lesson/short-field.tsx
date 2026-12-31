"use client";

import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * A few words beside other controls: one line is as tall as they are, and it grows as its words
 * wrap. It has no `maxLength`, since the count that comes with one needs a second line. What's too
 * long is said under it instead.
 */
export function ShortField({
  className,
  isWrong,
  label,
  language,
  onChange,
  placeholder,
  value,
}: {
  className?: string;
  isWrong: boolean;
  label: string;
  language: string;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <Textarea
      aria-invalid={isWrong || undefined}
      aria-label={label}
      autoComplete="off"
      className={cn("min-h-control py-[calc((var(--control-height)-1lh)/2-1px)]", className)}
      lang={language}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      value={value}
    />
  );
}
