import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { EmbeddedLessonPlayer } from "./embedded-lesson-player";
import { LessonReading } from "./lesson-reading";

export function EmbeddedLesson({
  brandSlug,
  lesson,
}: {
  brandSlug: string;
  lesson: PlayableLibraryLesson;
}) {
  return (
    <DrawnMath content={lesson}>
      <div className="lesson-played">
        <EmbeddedLessonPlayer brandSlug={brandSlug} lesson={lesson} />
      </div>
      <LessonReading className="mx-0 max-w-none p-0" lesson={lesson} />
    </DrawnMath>
  );
}
