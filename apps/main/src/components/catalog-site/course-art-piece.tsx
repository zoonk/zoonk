import { type Placed, placeStyle } from "@/components/marketing/poster";
import { type Subject } from "@zoonk/learn/_components/subject-label";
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
