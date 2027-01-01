import { Cast } from "@/components/marketing/poster-art";
import { type CastName } from "@/lib/public/cast";
import { type Subject } from "@zoonk/learn/_components/subject-label";
import { Scene } from "@zoonk/ui/components/poster";
import { ArtSkeleton, CourseArtPiece } from "./course-art-piece";
import { LessonCardLink } from "./lesson-card";
import { type ShownLesson } from "./library-lessons";

/** Where the art, a lesson that opens with words and the character stand. */
const PLACES = {
  art: { at: [90, 90, 450, 5], phone: [66, 14, 258, 5] },
  card: { at: [210, 90, 390, 4], phone: [100, 60, 270, 4] },
  cast: { at: [-10, 570, 230, -6], layer: 4 },
} as const;

/** While the course is read. On a phone the words above decide where the character stands. */
export function CourseSceneSkeleton({ cast }: { cast: CastName }) {
  return (
    <Scene height={860} phone={510}>
      <ArtSkeleton {...PLACES.art} />
      <Cast eager name={cast} phone={null} {...PLACES.cast} />
    </Scene>
  );
}

/**
 * A course beside its first words: its art, drawn big, with one of its lessons as it opens. A
 * course with no lesson to show has its art alone, bigger.
 */
export function CourseScene({
  cast,
  course,
  lesson,
  subject,
}: {
  cast: CastName;
  course: { imageUrl: string | null; instrument: string | null; targetLanguage: string | null };
  lesson: ShownLesson | null;
  subject: Subject;
}) {
  if (!lesson) {
    return (
      <Scene height={860} phone={400}>
        <CourseArtPiece
          at={[90, 170, 480, 5]}
          course={course}
          phone={[60, 30, 270, 5]}
          subject={subject}
        />
      </Scene>
    );
  }

  // A playing screen is taller than a lesson's words, so the art stands above it instead of behind it.
  const places = lesson.picture.play
    ? ({
        art: { at: [20, 40, 410, -5], phone: [20, 6, 236, -5] },
        card: { at: [250, 80, 330, 4], phone: [142, 44, 226, 4] },
      } as const)
    : PLACES;

  return (
    <Scene height={860} phone={510}>
      <CourseArtPiece course={course} layer={1} subject={subject} {...places.art} />
      <LessonCardLink layer={3} lesson={lesson} {...places.card} />
      <Cast eager name={cast} phone={[-2, 342, 120, -6]} {...PLACES.cast} />
    </Scene>
  );
}
