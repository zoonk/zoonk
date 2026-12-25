import { type ExamAreaColorKey } from "@zoonk/core/exams/exam-area-colors";
import { SubjectGlyph } from "../_components/subject-label";

export function AreaDot({ colorKey }: { colorKey: ExamAreaColorKey }) {
  return <SubjectGlyph className="size-2.5 rounded-full" subject={colorKey} />;
}
