import { type LessonCover as Cover } from "@zoonk/core/brands/lessons/company-course";
import { StillPicture } from "@zoonk/player/lesson/_components/still-picture";
import { cn } from "@zoonk/ui/lib/utils";

const WIDTHS = { computer: 72, phone: 72 };

/** A lesson's first real picture at the start of its row, or its room while it has none. */
export function LessonCover({ className, cover }: { className?: string; cover: Cover | null }) {
  return (
    <span
      className={cn(
        "bg-muted/60 my-2 block h-12 w-18 shrink-0 self-center overflow-hidden rounded-lg",
        className,
      )}
    >
      {cover && <StillPicture className="size-full rounded-lg" picture={cover} widths={WIDTHS} />}
    </span>
  );
}
