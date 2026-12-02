import { cn } from "@zoonk/ui/lib/utils";
import { hashSeed } from "@zoonk/utils/seeded-random";
import { type Subject, SubjectGlyph } from "../_components/subject-label";

/** Hues far apart on the wheel, so an exam's areas read as different colors. */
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
 * An exam's areas carry no course subject, so each takes a hue from its name: the same area is the
 * same dot on every page, whichever others it's listed with. Two that would share one take the
 * next free hue, in the order given.
 */
export function getAreaSubjects(names: readonly string[]): Map<string, Subject> {
  const taken = new Set<number>();
  const subjects = new Map<string, Subject>();

  for (const name of new Set(names)) {
    const preferred = hashSeed(name) % AREA_SUBJECTS.length;

    const hue =
      Array.from(
        { length: AREA_SUBJECTS.length },
        (_, step) => (preferred + step) % AREA_SUBJECTS.length,
      ).find((index) => !taken.has(index)) ?? preferred;

    taken.add(hue);
    subjects.set(name, AREA_SUBJECTS[hue] ?? "general");
  }

  return subjects;
}

export function AreaDot({ className, subject }: { className?: string; subject: Subject }) {
  return <SubjectGlyph className={cn("size-2.5 rounded-full", className)} subject={subject} />;
}
