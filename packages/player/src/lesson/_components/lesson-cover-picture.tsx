import { type LessonCover } from "@zoonk/core/brands/lessons/company-course";
import { cn } from "@zoonk/ui/lib/utils";
import { StillPicture } from "./still-picture";

/** What helps to find a company's lesson again: a thin icon in the ink around it, or its own photo. */
export function LessonCoverPicture({
  className,
  cover: { icon, picture },
  iconClassName,
  width,
}: {
  /** With its size. */
  className: string;
  cover: LessonCover;
  /** Where the icon is smaller than its place. */
  iconClassName?: string;
  /** A photo's at its largest, in CSS pixels. */
  width: number;
}) {
  return picture ? (
    <StillPicture
      className={cn("rounded-lg", className)}
      picture={picture}
      ratio={1}
      widths={{ computer: width, phone: width }}
    />
  ) : (
    <span className={cn("grid shrink-0 place-items-center", className)} data-slot="lesson-cover">
      {icon && (
        <svg
          aria-hidden="true"
          className={cn("size-full", iconClassName)}
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          viewBox="0 0 24 24"
        >
          <path d={icon} />
        </svg>
      )}
    </span>
  );
}
