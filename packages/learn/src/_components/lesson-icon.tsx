import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { cn } from "@zoonk/ui/lib/utils";

export const SMALL_WIDTH = 96;
export const LARGE_WIDTH = 256;

export type LessonIconProps = { className?: string; icon: LessonIcon; size: number };

/**
 * Decorative: the words beside an icon always say what it shows, so screen readers skip it. `sizes`
 * is for one drawn smaller on some screens, which can load the small file there.
 */
export function LessonIconImage({
  className,
  icon,
  loading,
  size,
  sizes = `${String(size)}px`,
}: LessonIconProps & {
  /** `lazy` for one far down a public page, or hidden until somebody picks it. */
  loading?: "lazy";
  sizes?: string;
}) {
  return (
    // oxlint-disable-next-line next/no-img-element -- Icons are stored at both sizes already; srcSet picks one without the optimizer.
    <img
      alt=""
      aria-hidden="true"
      className={cn("pointer-events-none shrink-0 select-none", className)}
      data-slot="lesson-icon"
      decoding="async"
      draggable={false}
      height={size}
      loading={loading}
      sizes={sizes}
      src={icon.smallUrl}
      srcSet={`${icon.smallUrl} ${String(SMALL_WIDTH)}w, ${icon.url} ${String(LARGE_WIDTH)}w`}
      width={size}
    />
  );
}
