import { cn } from "@zoonk/ui/lib/utils";

const MARK_CLASS =
  "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[22%] font-semibold";

const LETTERS_CLASS = "text-[42cqw] leading-none";

/** Black or white letters, whichever reads on the company's own color. */
function inkOn(color: string) {
  return `oklch(from ${color} clamp(0, (0.71 - l) * 1000, 1) 0 0)`;
}

/** For a mark drawn outside a page, such as on paper. */
export function toInitials(name: string, count: number): string {
  return name
    .split(/[\s\-_/]+/u)
    .flatMap((word) => {
      const [letter] = word.replace(/^[^\p{L}\p{N}]+/u, "");
      return letter ? [letter] : [];
    })
    .slice(0, count)
    .join("")
    .toUpperCase();
}

/**
 * A company's own icon in the app's tile shape, or its initials on its color when it has none.
 * Its name sits beside it, so the mark itself says nothing to a screen reader.
 */
export function CompanyMark({
  className,
  color,
  isTiny = false,
  logo,
  name,
}: {
  className?: string;
  /** `#rrggbb`. */
  color?: string | null;
  /** One larger letter, where two are too small to read. */
  isTiny?: boolean;
  logo?: string | null;
  name: string;
}) {
  if (logo) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          MARK_CLASS,
          "after:ring-foreground/10 bg-white after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-inset",
          className,
        )}
        data-slot="company-mark"
      >
        {/* oxlint-disable-next-line next/no-img-element -- The packages have no image service; it's a small icon we already store. */}
        <img alt="" className="size-full object-contain" src={logo} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        MARK_CLASS,
        "@container-size",
        !color && "bg-foreground text-background",
        className,
      )}
      data-slot="company-mark"
      style={color ? { backgroundColor: color, color: inkOn(color) } : undefined}
    >
      <span className={isTiny ? "text-[66cqw] leading-none" : LETTERS_CLASS}>
        {toInitials(name, isTiny ? 1 : 2)}
      </span>
    </span>
  );
}

/** What a company makes, by its own picture, or by the first letter of its name. */
export function ProductMark({
  className,
  image,
  name,
}: {
  className?: string;
  image: string | null;
  name: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        MARK_CLASS,
        "bg-muted text-foreground in-aria-[current]:bg-background @container-size",
        className,
      )}
      data-slot="product-mark"
    >
      {image ? (
        // oxlint-disable-next-line next/no-img-element -- The packages have no image service; it's a small picture we already store.
        <img alt="" className="size-full object-cover" src={image} />
      ) : (
        <span className={LETTERS_CLASS}>{toInitials(name, 1)}</span>
      )}
    </span>
  );
}
