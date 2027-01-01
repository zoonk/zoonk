import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { KindIcon } from "./kind-tile";
import { LessonIconImage } from "./lesson-icon";
import { LessonIconDrawing } from "./lesson-icon-drawing";

/**
 * A lesson by its picture: in color once it's learned or next, a line drawing while it waits. One
 * with no picture shows a lesson's own mark in the same room.
 */
export function LessonPicture({
  className,
  drawn = false,
  loading,
  picture,
  size,
  sizes,
}: {
  className?: string;
  /** As a line drawing. */
  drawn?: boolean;
  loading?: "lazy";
  picture: LessonIcon | null;
  size: number;
  /** For one in color that some screens draw smaller. */
  sizes?: string;
}) {
  if (!picture) {
    return (
      <span
        aria-hidden="true"
        className={cn("grid shrink-0 place-items-center", className)}
        data-slot="lesson-picture"
      >
        <KindIcon className="size-1/2 max-h-14 min-h-4 max-w-14 min-w-4" kind="lesson" />
      </span>
    );
  }

  const props = { className: cn("object-contain", className), icon: picture, size };

  return drawn ? (
    <LessonIconDrawing {...props} />
  ) : (
    <LessonIconImage loading={loading} sizes={sizes} {...props} />
  );
}
