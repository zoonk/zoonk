import { cn } from "@zoonk/ui/lib/utils";
import { type Subject, SubjectGlyph } from "../_components/subject-label";

/** Far apart on the wheel, so an exam's first four areas never read as one color. */
const AREA_SUBJECTS: readonly Subject[] = [
  "languages",
  "general",
  "geography",
  "health",
  "business",
  "math",
  "history",
  "tech",
];

/**
 * An exam's areas carry no course subject, so each takes a hue by its place in the exam's own
 * order: the same area is the same dot on every page that lists the exam in that order.
 */
export function getAreaSubjects(names: readonly string[]): Map<string, Subject> {
  const unique = [...new Set(names)];

  return new Map(
    unique.map((name, index) => [name, AREA_SUBJECTS[index % AREA_SUBJECTS.length] ?? "general"]),
  );
}

export function AreaDot({ className, subject }: { className?: string; subject: Subject }) {
  return <SubjectGlyph className={cn("size-2.5 rounded-full", className)} subject={subject} />;
}
