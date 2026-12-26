import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, type ReactNode, isValidElement } from "react";

/**
 * A color field, each with one job: `blue` for goals, plans and exams, `mint` for talking (the tutor,
 * languages), `violet` for a fight and for work, `peach` for exploring (maps, courses), `sky` for
 * doing (lessons, review), and `paper` between them.
 */
export type Tone = "blue" | "mint" | "paper" | "peach" | "sky" | "violet";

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

/** Letters in a row that a laptop's column can't hold at a headline's full size: "Schulungsgesetze,". */
const LONG_WORD = /\S{16,}/u;

function hasLongWord(node: ReactNode): boolean {
  if (Array.isArray(node)) {
    return node.some((child: ReactNode) => hasLongWord(child));
  }

  return isValidElement<{ children?: ReactNode }>(node)
    ? hasLongWord(node.props.children)
    : typeof node === "string" && LONG_WORD.test(node);
}

/** Two short lines: the second, in `<em>`, takes the field's accent and a line of its own. */
export function Headline({
  as: Tag = "h2",
  children,
  className,
  size = "section",
  ...props
}: ComponentProps<"h2"> & { as?: "h1" | "h2" | "p"; size?: HeadlineSize }) {
  return (
    <Tag
      className={cn("st-headline", className)}
      data-long={hasLongWord(children) || undefined}
      data-size={size}
      data-slot="headline"
      {...props}
    >
      {children}
    </Tag>
  );
}
