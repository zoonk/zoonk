import { type ExamAreaColorKey } from "@zoonk/core/exams/exam-area-colors";
import { cn } from "@zoonk/ui/lib/utils";
import { SubjectGlyph } from "../_components/subject-label";

export function AreaDot({
  className,
  colorKey,
}: {
  className?: string;
  colorKey: ExamAreaColorKey;
}) {
  return <SubjectGlyph className={cn("size-2.5 rounded-full", className)} subject={colorKey} />;
}
