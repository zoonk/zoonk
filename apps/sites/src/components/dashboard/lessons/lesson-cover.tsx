import { type LessonCover as Cover } from "@zoonk/core/brands/lessons/company-course";
import { LessonCoverPicture } from "@zoonk/player/lesson/_components/lesson-cover-picture";
import { cn } from "@zoonk/ui/lib/utils";

const WIDTH = 48;

export function LessonCover({ className, cover }: { className?: string; cover: Cover }) {
  return (
    <LessonCoverPicture
      className={cn("my-2 size-12 self-center", className)}
      cover={cover}
      width={WIDTH}
    />
  );
}
