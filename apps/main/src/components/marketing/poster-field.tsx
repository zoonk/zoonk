import { type Tone } from "@/lib/public/tones";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, type ReactNode } from "react";

/**
 * A section of the public site: a color field the width of the page. It slides over the one before
 * with round shoulders (`first` has none), and `clip` ends what lies on it at its own foot.
 */
export function Field({
  children,
  className,
  clip = false,
  first = false,
  tone,
  ...props
}: ComponentProps<"section"> & { clip?: boolean; first?: boolean; tone: Tone }) {
  return (
    <section
      className={cn("st-field", className)}
      data-clip={clip || undefined}
      data-first={first || undefined}
      data-tone={tone}
      {...props}
    >
      {children}
    </section>
  );
}

export type HeadlineSize = "giant" | "goal" | "hero" | "poster" | "section" | "small" | "wide";

/** A headline's second line, in the accent. */
export const em = (chunks: ReactNode) => <em>{chunks}</em>;

/** Two short lines: the second, in `<em>`, takes the field's accent and a line of its own. */
export function Headline({
  as: Tag = "h2",
  children,
  className,
  size = "section",
  ...props
}: ComponentProps<"h2"> & { as?: "h1" | "h2" | "p"; size?: HeadlineSize }) {
  return (
    <Tag className={cn("st-headline", className)} data-size={size} data-slot="headline" {...props}>
      {children}
    </Tag>
  );
}
