import { type LessonCover as Cover } from "@zoonk/core/brands/lessons/company-course";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { cn } from "@zoonk/ui/lib/utils";

const WIDTH = 40;

export function LessonCover({ className, cover }: { className?: string; cover: Cover }) {
  return (
    <LessonCoverPicture
      className={cn("bg-muted/60 my-2 size-10 self-center rounded-lg", className)}
      cover={cover}
      iconClassName="size-5.5"
      width={WIDTH}
    />
  );
}
