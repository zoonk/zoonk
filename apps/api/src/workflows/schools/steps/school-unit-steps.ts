import { type FoundLessonSource, linkLessonSources } from "@zoonk/core/library/lessons/lesson-laws";
import {
  loadClassLessons,
  loadClassSources,
} from "@zoonk/core/library/official-units/class-inputs";
import {
  hasUnpicturedQuestion,
  reopenLessonPictures,
} from "@zoonk/core/library/official-units/lesson-pictures";
import { loadLessonProofs } from "@zoonk/core/library/official-units/lesson-proofs";
import { planUnit } from "@zoonk/core/library/official-units/plan-unit";
import {
  planUnitSkills,
  saveSchoolUnit,
  saveUnitSkills,
} from "@zoonk/core/library/official-units/save-school-unit";
import {
  type PlannedUnit,
  type SchoolUnitInput,
  type UnitLesson,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";
import { payOnce } from "./pay-once";

export async function planUnitStep(input: SchoolUnitInput, at: KeptAt | null) {
  "use step";
  return payOnce(at, () => planUnit(input));
}

export async function planUnitSkillsStep(input: Parameters<typeof planUnitSkills>[0]) {
  "use step";
  return planUnitSkills(input);
}

export async function saveUnitSkillsStep(
  input: Parameters<typeof saveUnitSkills>[0],
  at: KeptAt | null,
) {
  "use step";
  return payOnce(at, () => saveUnitSkills(input));
}

export async function saveUnitStep(input: Parameters<typeof saveSchoolUnit>[0]) {
  "use step";
  return saveSchoolUnit(input);
}

/** Each lesson reads the unit's official documents that are about its own items. */
export async function linkUnitSourcesStep({
  found,
  input,
  lessons,
  unit,
}: {
  /** One for each of the unit's sources, in order; null when it couldn't be found or read. */
  found: (FoundLessonSource | null)[];
  input: SchoolUnitInput;
  lessons: UnitLesson[];
  unit: PlannedUnit;
}): Promise<void> {
  "use step";

  await Promise.all(
    lessons.map(({ curriculum, lessonId, title }, index) => {
      const codes = new Set(curriculum.items.map(({ code }) => code));
      const lesson = unit.lessons[index];

      const sources = found.flatMap((source, position) =>
        source && unit.sources[position]?.codes.some((code) => codes.has(code)) ? [source] : [],
      );

      return linkLessonSources({
        lessonId,
        prompt: {
          chapterTitle: unit.title,
          courseTitle: input.subject,
          isPrivate: false,
          language: input.language,
          lessonDescription: lesson?.description ?? "",
          lessonTitle: title,
          skills: lesson?.skills ?? [],
        },
        sources,
      });
    }),
  );
}

export async function reopenLessonPicturesStep(lessonId: string): Promise<number> {
  "use step";
  return reopenLessonPictures(lessonId);
}

export async function hasUnpicturedQuestionStep(lessonId: string): Promise<boolean> {
  "use step";
  return hasUnpicturedQuestion(lessonId);
}

export async function loadLessonProofsStep(lessonId: string) {
  "use step";
  return loadLessonProofs(lessonId);
}

export async function loadClassInputStep({
  lessonIds,
  query,
}: {
  lessonIds: string[];
  query: string;
}) {
  "use step";

  const [lessons, documents] = await Promise.all([
    loadClassLessons(lessonIds),
    lessonIds[0] ? loadClassSources({ lessonId: lessonIds[0], query }) : { sourceNames: [] },
  ]);

  return { lessons, ...documents };
}
