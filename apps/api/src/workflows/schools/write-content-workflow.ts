import { type WritingKey } from "@zoonk/core/library/official-units/claim-writing";
import {
  type PlannedUnit,
  type TaughtProof,
  type UnitLesson,
  type UnitSkills,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { toTaughtParts } from "@zoonk/core/library/official-units/unit-parts";
import { type OwnLessonRun, type WritingRun } from "@zoonk/core/schools/content/writing-run";
import { sleep } from "workflow";
import { start } from "workflow/api";
import { resolveIdentities } from "../_shared/library-identity";
import { repeatUntil } from "../_shared/repeat-until";
import { joinRun } from "../_shared/run-token";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { lessonImagesWorkflow } from "../images/lesson-images-workflow";
import { type LessonContentInput, lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { readLessonStatusStep } from "../lessons/steps/read-lesson-status-step";
import { type KeepAnswer } from "./keep-answer";
import { linkUnitSources } from "./link-unit-sources";
import {
  beginWritingStep,
  endWritingStep,
  saveWritingStep,
  storeWrittenStep,
} from "./steps/content-steps";
import {
  hasUnpicturedQuestionStep,
  loadClassInputStep,
  loadLessonProofsStep,
  planUnitSkillsStep,
  planUnitStep,
  reopenLessonPicturesStep,
  saveUnitSkillsStep,
  saveUnitStep,
} from "./steps/school-unit-steps";
import { writeSchoolClass } from "./write-school-class";

type Placed = { courseId: string; lessons: UnitLesson[] };
type Run = WritingRun & { ids: string[] };
type Planned = { skills: UnitSkills; unit: PlannedUnit };
type WrittenLesson = UnitLesson & { proofs: TaughtProof[]; status: "ready" | "stopped" };

/** Whose cost a call is, when both pieces are written by one run. */
function inputFor({ input }: Run, writingId: string) {
  return { ...input, analytics: { ...input.analytics, writingId } };
}

/** Reads what an earlier run was told, or asks and keeps the answer on these rows before going on. */
function keepOn({ ids, saved }: { ids: readonly string[]; saved: Run["saved"] }): KeepAnswer {
  return async <T>(name: string, ask: () => Promise<T>): Promise<T> => {
    if (Object.hasOwn(saved, name)) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only this workflow writes what it keeps, under this name.
      return saved[name] as T;
    }

    const answer = await ask();
    await saveWritingStep({ ids, part: { [name]: answer } });
    return answer;
  };
}

/** What the item asks, part by part, and the library's skills behind it. Both pieces start from them. */
async function planItem(run: Run): Promise<Planned> {
  const { input } = run;
  const keep = keepOn(run);
  const unit = await keep("unit", () => planUnitStep(input));

  const skills = await keep("skills", async () => {
    const planned = await planUnitSkillsStep({ input, unit });
    const resolutions = await resolveIdentities(planned.batch);
    return saveUnitSkillsStep({ resolutions, skills: planned, unit });
  });

  return { skills, unit };
}

/** The lesson draws its pictures on its own, so this waits for them, and tries once more for a lost one. */
async function hasItsPictures({
  analytics,
  lessonId,
}: {
  analytics: WritingRun["input"]["analytics"];
  lessonId: string;
}): Promise<boolean> {
  const draw = async () => joinRun(await start(lessonImagesWorkflow, [{ analytics, lessonId }]));
  await draw();

  if ((await reopenLessonPicturesStep(lessonId)) > 0) {
    await draw();
  }

  return !(await hasUnpicturedQuestionStep(lessonId));
}

/** Whether it can be opened, with its pictures. */
async function isLessonWritten(input: LessonContentInput): Promise<boolean> {
  const { analytics, lessonId } = input;

  if ((await readLessonStatusStep(lessonId)) !== "ready") {
    await joinRun(await start(lessonContentWorkflow, [{ ...input, wait: "later" }]));
  }

  return (
    (await readLessonStatusStep(lessonId)) === "ready" && hasItsPictures({ analytics, lessonId })
  );
}

async function writeLesson({
  analytics,
  lesson,
}: {
  analytics: WritingRun["input"]["analytics"];
  lesson: UnitLesson;
}): Promise<WrittenLesson> {
  const { curriculum, lessonId } = lesson;

  return (await isLessonWritten({ analytics, curriculum, lessonId }))
    ? { ...lesson, proofs: await loadLessonProofsStep(lessonId), status: "ready" }
    : { ...lesson, proofs: [], status: "stopped" };
}

function toStored({ planned: { skills, unit }, run }: { planned: Planned; run: Run }) {
  const { code, itemId } = run;

  return { itemSkills: skills.itemSkills, items: { ids: { [code]: itemId } }, unit };
}

/** Schools have each lesson as soon as it's checked, while the others and the class are still being written. */
async function writeLessons({
  lessonsId,
  planned,
  run,
}: {
  lessonsId: string;
  planned: Planned;
  run: Run;
}): Promise<string[]> {
  const input = inputFor(run, lessonsId);
  const { unit } = planned;

  const placed = await keepOn({ ids: [lessonsId], saved: run.saved })("placed", async () => {
    const saved = await saveUnitStep({ input, place: run.place, skills: planned.skills, unit });
    await linkUnitSources({ input, lessons: saved.lessons, unit });
    return saved;
  });

  const lessons = await Promise.all(
    placed.lessons.map(async (lesson) => {
      const written = await writeLesson({ analytics: input.analytics, lesson });
      await storeWrittenStep({ ...toStored({ planned, run }), lessons: [written], plans: [] });
      return written;
    }),
  );

  const isWhole = lessons.every(({ status }) => status === "ready");
  await endWritingStep({ ids: [lessonsId], state: isWhole ? "written" : "stopped" });

  if (!isWhole) {
    await reportFromWorkflow("A lesson of an official item was held back", {
      tags: { "writing.id": lessonsId },
    });
  }

  return lessons.flatMap(({ lessonId, status }) => (status === "ready" ? [lessonId] : []));
}

/** The lessons somebody else had written for it before. */
async function listReadyLessons({ saved }: Run): Promise<string[]> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only this workflow writes what it keeps.
  const placed = saved.placed as Placed | undefined;

  const lessons = await Promise.all(
    (placed?.lessons ?? []).map(async ({ lessonId }) => ({
      lessonId,
      status: await readLessonStatusStep(lessonId),
    })),
  );

  return lessons.flatMap(({ lessonId, status }) => (status === "ready" ? [lessonId] : []));
}

/** A class builds on its lessons' ideas and stays away from their cases, so it's written after them. */
async function writeClass({
  classPlanId,
  lessonIds,
  planned,
  run,
}: {
  classPlanId: string;
  lessonIds: string[];
  planned: Planned;
  run: Run;
}): Promise<void> {
  const { code } = run;
  const input = inputFor(run, classPlanId);
  const [item] = input.items;
  const read = await loadClassInputStep({ lessonIds, query: item?.text ?? planned.unit.title });

  const plan = await writeSchoolClass(
    { ...read, code, parts: toTaughtParts({ code, unit: planned.unit }), unit: input },
    { canWait: run.canWait, keep: keepOn({ ids: [classPlanId], saved: run.saved }) },
  );

  await storeWrittenStep({ ...toStored({ planned, run }), lessons: [], plans: [plan] });

  const isReady = plan.status === "ready";
  await endWritingStep({ ids: [classPlanId], state: isReady ? "written" : "stopped" });

  if (!isReady) {
    await reportFromWorkflow("A class of an official item was held back", {
      tags: { "writing.id": classPlanId },
    });
  }
}

async function writePieces(run: Run): Promise<void> {
  const { classPlanId, lessonsId } = run;
  const planned = await planItem(run);

  const lessonIds = lessonsId
    ? await writeLessons({ lessonsId, planned, run })
    : await listReadyLessons(run);

  if (classPlanId) {
    await writeClass({ classPlanId, lessonIds, planned, run });
  }
}

/** From its file alone, for its school alone. One set aside before was asked for again by its teacher. */
async function writeOwnLesson({ analytics, lessonId, writingId }: OwnLessonRun): Promise<void> {
  const isWritten = await isLessonWritten({ analytics, lessonId, releaseSetAside: true });
  await endWritingStep({ ids: [writingId], state: isWritten ? "written" : "stopped" });

  if (!isWritten) {
    await reportFromWorkflow("A lesson from a teacher's file was held back", {
      tags: { "writing.id": writingId },
    });
  }
}

const TOUCH_EVERY = "10m";
/** Nine days, longer than every batch of a class one after the other. */
const MAX_TOUCHES = 1296;

/** Says every few minutes that this run is alive, since a quiet one is taken for dead and started again. */
async function touchUntil({ ids, work }: { ids: string[]; work: Promise<void> }): Promise<void> {
  const isOver = () => Promise.race([work.then(() => true), sleep(TOUCH_EVERY).then(() => false)]);

  await repeatUntil<boolean>({
    done: (over) => over,
    run: async (previous) => {
      if (previous !== undefined) {
        await saveWritingStep({ ids, part: {} });
      }

      return isOver();
    },
    times: MAX_TOUCHES,
  });
}

/**
 * Writes what a school asked for: the lessons of an official item, its class, or both, or one lesson from a
 * teacher's own file. Everything it pays for is kept on its rows, so a run that takes over goes on from there.
 */
export async function writeContentWorkflow(key: WritingKey): Promise<void> {
  "use workflow";

  const begun = await beginWritingStep(key);

  if (!begun) {
    return;
  }

  if (begun.kind === "ownLesson") {
    await touchUntil({ ids: [begun.writingId], work: writeOwnLesson(begun) });
    return;
  }

  const { classPlanId, lessonsId } = begun;
  const ids = [classPlanId, lessonsId].filter((id) => id !== null);
  await touchUntil({ ids, work: writePieces({ ...begun, ids }) });
}
