import { LessonIconImage } from "@zoonk/learn/_components/lesson-icon";
import { cn } from "@zoonk/ui/lib/utils";
import { useLessonPlayerConfig } from "../lesson-player-context";

/** An icon the lesson's screens name. While it isn't drawn its room stays empty. */
export function DrawnIcon({
  className,
  name,
  size,
}: {
  className: string;
  name: string;
  size: number;
}) {
  const { lesson } = useLessonPlayerConfig();
  const icon = (lesson.drawing?.icons ?? lesson.icons)?.[name];

  return icon ? (
    <LessonIconImage className={className} icon={icon} size={size} />
  ) : (
    <span aria-hidden="true" className={cn("block shrink-0", className)} />
  );
}
