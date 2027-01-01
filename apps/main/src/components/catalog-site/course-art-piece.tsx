import { FieldSkeleton } from "@/components/public/words-skeleton";
import { type Subject } from "@zoonk/learn/_components/subject-label";
import { type Placed, placeStyle } from "@zoonk/ui/components/poster";
import { CourseArt } from "./course-art";
import { getInstrumentArt } from "./instrument-art";

/** A course's picture lying in a first screen's scene. */
export function CourseArtPiece({
  course,
  subject,
  ...placed
}: Placed & {
  course: { imageUrl: string | null; instrument: string | null; targetLanguage: string | null };
  subject: Subject;
}) {
  return (
    <CourseArt
      className="st-figure"
      course={course}
      eager
      instrumentArt={getInstrumentArt(course)}
      sizes="(width < 64rem) 80vw, 560px"
      style={placeStyle(placed)}
      subject={subject}
    />
  );
}

export function ArtSkeleton(placed: Placed) {
  return (
    <FieldSkeleton
      className="st-figure aspect-4/3 rounded-[14%/18.6%] bg-[color-mix(in_oklch,var(--st-ink)_6%,transparent)]"
      style={{ ...placeStyle(placed), marginTop: "calc(var(--w) / 8 * var(--u))" }}
    />
  );
}
