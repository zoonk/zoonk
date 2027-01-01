import { getCompanyInk } from "@zoonk/ui/lib/company-ink";
import { cn } from "@zoonk/ui/lib/utils";

const MARK_CLASS =
  "relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[22%] font-semibold";

/** So a picture on white still has the tile's shape on a white page. */
const PICTURE_CLASS =
  "bg-white after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-foreground/10 after:ring-inset";

const LETTERS_CLASS = "text-[42cqw] leading-none";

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
  ink = color ? getCompanyInk(color) : undefined,
  isTiny = false,
  logo,
  name,
}: {
  className?: string;
  /** `#rrggbb`. */
  color?: string | null;
  /** Its letters' color, where they have to be read by everybody and not only look right on `color`. */
  ink?: string;
  /** One larger letter, where two are too small to read. */
  isTiny?: boolean;
  logo?: string | null;
  name: string;
}) {
  if (logo) {
    return (
      <span
        aria-hidden="true"
        className={cn(MARK_CLASS, PICTURE_CLASS, className)}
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
        color
          ? "inset-ring inset-ring-[light-dark(transparent,rgb(255_255_255/0.12))]"
          : "bg-foreground text-background",
        className,
      )}
      data-slot="company-mark"
      style={color ? { backgroundColor: color, color: ink } : undefined}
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
        image
          ? PICTURE_CLASS
          : "bg-muted text-foreground in-aria-[current]:bg-background @container-size",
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
