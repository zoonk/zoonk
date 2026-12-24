import {
  type ItemSkills,
  type PlannedUnit,
  type SchoolUnitInput,
  type TaughtProof,
  type TeachingPlan,
  type UnitLesson,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { findMissingItems, toTaughtParts } from "@zoonk/core/library/official-units/unit-parts";
import { start } from "workflow/api";
import { resolveIdentities } from "../_shared/library-identity";
import { joinRun } from "../_shared/run-token";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { readLessonStatusStep } from "../lessons/steps/read-lesson-status-step";
import { fromGuideline, lookUpNamedSources } from "../research/named-sources";
import {
  hasUnpicturedQuestionStep,
  linkUnitSourcesStep,
  loadClassInputStep,
  loadLessonProofsStep,
  planUnitSkillsStep,
  planUnitStep,
  reopenLessonPicturesStep,
  saveUnitStep,
} from "./steps/school-unit-steps";
import { writeSchoolClass } from "./write-school-class";

type SchoolUnitResult = {
  itemSkills: ItemSkills[];
  /** Items that neither checked lessons nor a checked plan teach whole. */
  missing: string[];
  plans: TeachingPlan[];
  courseId: string;
  lessons: (UnitLesson & { proofs: TaughtProof[]; status: "ready" | "stopped" })[];
  unit: PlannedUnit;
};

async function saveUnit({ input, unit }: { input: SchoolUnitInput; unit: PlannedUnit }) {
  const skills = await planUnitSkillsStep({ input, unit });
  return saveUnitStep({ input, resolutions: await resolveIdentities(skills.batch), skills, unit });
}

/** Official documents are read before anything is written; one that can't be read is left out. */
async function linkSources({
  input,
  lessons,
  unit,
}: {
  input: SchoolUnitInput;
  lessons: UnitLesson[];
  unit: PlannedUnit;
}): Promise<void> {
  const found = await Promise.all(
    unit.sources.map(async ({ name, officialDomains, publisher, queries, terms }) => {
      const [source] = await lookUpNamedSources({
        isPrivate: false,
        named: [
          fromGuideline({
            language: input.language,
            name,
            officialDomains,
            passageTerms: terms,
            publisher,
            queries,
            searchTerms: terms,
          }),
        ],
      });

      return source ?? null;
    }),
  );

  if (found.some((source) => source !== null)) {
    await linkUnitSourcesStep({ found, input, lessons, unit });
  }
}

/** The lesson draws its pictures on its own, so this waits for them, and tries once more for a lost one. */
async function hasItsPictures({
  analytics,
  lessonId,
}: {
  analytics: SchoolUnitInput["analytics"];
  lessonId: string;
}): Promise<boolean> {
  const draw = async () => joinRun(await start(lessonImagesWorkflow, [{ analytics, lessonId }]));
  await draw();

  if ((await reopenLessonPicturesStep(lessonId)) > 0) {
    await draw();
  }

  return !(await hasUnpicturedQuestionStep(lessonId));
}

async function writeLesson({
  analytics,
  lesson,
}: {
  analytics: SchoolUnitInput["analytics"];
  lesson: UnitLesson;
}): Promise<SchoolUnitResult["lessons"][number]> {
  const { curriculum, lessonId } = lesson;

  await joinRun(
    await start(lessonContentWorkflow, [{ analytics, curriculum, lessonId, wait: "later" }]),
  );

  const status = await readLessonStatusStep(lessonId);

  return status === "ready" && (await hasItsPictures({ analytics, lessonId }))
    ? { ...lesson, proofs: await loadLessonProofsStep(lessonId), status }
    : { ...lesson, proofs: [], status: "stopped" };
}

async function writeItemClass({
  code,
  input,
  lessons,
  unit,
}: {
  code: string;
  input: SchoolUnitInput;
  lessons: SchoolUnitResult["lessons"];
  unit: PlannedUnit;
}): Promise<TeachingPlan> {
  const parts = toTaughtParts({ code, unit });

  const lessonIds = lessons.flatMap(({ curriculum, lessonId, status }) =>
    status === "ready" && curriculum.items.some((item) => item.code === code) ? [lessonId] : [],
  );

  const item = input.items.find((entry) => entry.code === code);
  const read = await loadClassInputStep({ lessonIds, query: item?.text ?? unit.title });

  return writeSchoolClass({ ...read, code, parts, unit: input });
}

/**
 * From official items to a unit a teacher can give: its lessons, and for each item a class with an
 * activity, a quick check and a worksheet. Nothing is lost on the way without a refusal.
 */
export async function writeSchoolUnitWorkflow(input: SchoolUnitInput): Promise<SchoolUnitResult> {
  "use workflow";

  const unit = await planUnitStep(input);
  const saved = await saveUnit({ input, unit });
  await linkSources({ input, lessons: saved.lessons, unit });

  const lessons = await Promise.all(
    saved.lessons.map((lesson) => writeLesson({ analytics: input.analytics, lesson })),
  );

  // A class builds on its lessons' ideas and stays away from their cases, so it's written after.
  const plans = await Promise.all(
    input.items.map(({ code }) => writeItemClass({ code, input, lessons, unit })),
  );

  return {
    courseId: saved.courseId,
    itemSkills: saved.itemSkills,
    lessons,
    missing: findMissingItems({
      items: unit.items,
      lessonProofs: lessons.flatMap(({ proofs }) => proofs),
      plans,
    }),
    plans,
    unit,
  };
}
