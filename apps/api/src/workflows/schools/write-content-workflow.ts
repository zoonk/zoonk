import { startLevelTestBank } from "@/lib/level-test-bank";
import { type WritingKey } from "@zoonk/core/library/official-units/claim-writing";
import {
  type PlannedUnit,
  type TaughtProof,
  type UnitLesson,
  type UnitSkills,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { toTaughtParts } from "@zoonk/core/library/official-units/unit-parts";
import { type KeptAt } from "@zoonk/core/library/official-units/writing-rows";
import {
  type LanguageRun,
  type LevelTestRun,
  type OwnLessonRun,
  type PieceRun,
  type WritingRun,
} from "@zoonk/core/schools/content/writing-run";
import { sleep } from "workflow";
import { start } from "workflow/api";
import { resolveIdentities } from "../_shared/library-identity";
import { repeatUntil } from "../_shared/repeat-until";
import { joinRun, waitForRun } from "../_shared/run-token";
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
import { storeWritingTaskStep } from "./steps/writing-task-steps";
import { writeLanguageOutline } from "./write-language-outline";
import { writeSchoolClass } from "./write-school-class";
import { writeWritingTask } from "./write-writing-task";

type Placed = { courseId: string; lessons: UnitLesson[] };
type Run = WritingRun & { ids: string[] };
type Planned = { skills: UnitSkills; unit: PlannedUnit };
type WrittenLesson = UnitLesson & { proofs: TaughtProof[]; status: "ready" | "stopped" };

/** Whose cost a call is, when both pieces are written by one run: each has its own row, and its own school. */
function inputFor({ input }: Run, { schoolId, writingId }: PieceRun) {
  return { ...input, analytics: { schoolId, writingId } };
}

/** Reads what an earlier run was told, or asks, and the step that pays keeps the answer on these rows. */
function keepOn({ ids, saved }: { ids: readonly string[]; saved: Run["saved"] }): KeepAnswer {
  return async <T>(name: string, ask: (at: KeptAt) => Promise<T>): Promise<T> =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only this workflow's steps write what they keep, under this name.
    Object.hasOwn(saved, name) ? (saved[name] as T) : ask({ ids, name });
}

/** What the item asks, part by part, and the library's skills behind it. Both pieces start from them. */
async function planItem(run: Run): Promise<Planned> {
  const { input } = run;
  const keep = keepOn(run);
  const unit = await keep("unit", (at) => planUnitStep(input, at));

  const skills = await keep("skills", async (at) => {
    const planned = await planUnitSkillsStep({ input, unit });
    const resolutions = await resolveIdentities(planned.batch);
    return saveUnitSkillsStep({ resolutions, skills: planned, unit }, at);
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

  const isWritten = await isLessonWritten({ analytics, curriculum, lessonId });
  const proofs = isWritten ? await loadLessonProofsStep(lessonId) : [];

  // One that teaches nothing the item asks is no lesson of it, whatever else it teaches.
  return {
    ...lesson,
    proofs,
    status: proofs.some(({ isTaught }) => isTaught) ? "ready" : "stopped",
  };
}

function toStored({ planned: { skills, unit }, run }: { planned: Planned; run: Run }) {
  const { code, itemId } = run;

  return { itemSkills: skills.itemSkills, items: { ids: { [code]: itemId } }, unit };
}

/** Schools have each lesson as soon as it's checked, while the others and the class are still being written. */
async function writeLessons({
  piece,
  planned,
  run,
}: {
  piece: PieceRun;
  planned: Planned;
  run: Run;
}): Promise<string[]> {
  const input = inputFor(run, piece);
  const ids = [piece.writingId];
  const { unit } = planned;

  const placed = await keepOn({ ids, saved: run.saved })("placed", async () => {
    const saved = await saveUnitStep({ input, place: run.place, skills: planned.skills, unit });
    await linkUnitSources({ input, lessons: saved.lessons, unit });
    await saveWritingStep({ ids, part: { placed: saved } });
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
  await endWritingStep({ ids, state: isWhole ? "written" : "stopped" });

  if (!isWhole) {
    await reportFromWorkflow("A lesson of an official item was held back", {
      tags: { "writing.id": piece.writingId },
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
  lessonIds,
  piece,
  planned,
  run,
}: {
  lessonIds: string[];
  piece: PieceRun;
  planned: Planned;
  run: Run;
}): Promise<void> {
  const { code } = run;
  const input = inputFor(run, piece);
  const ids = [piece.writingId];
  const [item] = input.items;
  const read = await loadClassInputStep({ lessonIds, query: item?.text ?? planned.unit.title });

  const plan = await writeSchoolClass(
    { ...read, code, parts: toTaughtParts({ code, unit: planned.unit }), unit: input },
    { canWait: run.canWait, keep: keepOn({ ids, saved: run.saved }) },
  );

  await storeWrittenStep({ ...toStored({ planned, run }), lessons: [], plans: [plan] });

  const isReady = plan.status === "ready";
  await endWritingStep({ ids, state: isReady ? "written" : "stopped" });

  if (!isReady) {
    await reportFromWorkflow("A class of an official item was held back", {
      tags: { "writing.id": piece.writingId },
    });
  }
}

/** Written from the item alone, so it waits for none of the rest and nothing waits for it. */
async function writeTask({
  run,
  task,
}: {
  run: Run;
  task: NonNullable<WritingRun["writingTask"]>;
}): Promise<void> {
  const { input, ...piece } = task;
  const ids = [piece.writingId];

  const written = await writeWritingTask(
    { ...input, unit: inputFor(run, piece) },
    { canWait: run.canWait, keep: keepOn({ ids, saved: run.saved }) },
  );

  await storeWritingTaskStep({ itemId: run.itemId, task: written });
  const isReady = written.status === "ready";
  await endWritingStep({ ids, state: isReady ? "written" : "stopped" });

  if (!isReady) {
    await reportFromWorkflow("Something to write for an official item was held back", {
      tags: { "writing.id": piece.writingId },
    });
  }
}

async function writeUnit(run: Run): Promise<void> {
  const { classPlan, lessons } = run;

  if (!classPlan && !lessons) {
    return;
  }

  const planned = await planItem(run);

  const lessonIds = lessons
    ? await writeLessons({ piece: lessons, planned, run })
    : await listReadyLessons(run);

  if (classPlan) {
    await writeClass({ lessonIds, piece: classPlan, planned, run });
  }
}

async function writePieces(run: Run): Promise<void> {
  const { writingTask } = run;

  await Promise.all([
    writeUnit(run),
    ...(writingTask ? [writeTask({ run, task: writingTask })] : []),
  ]);
}

/** A lesson by itself, with its sources already on it. A private one set aside was asked for again by its teacher. Everyone's waits for our team. */
async function writeOwnLesson({
  isShared,
  lessonId,
  schoolId,
  writingId,
}: OwnLessonRun): Promise<void> {
  const analytics = { schoolId, writingId };
  const isWritten = await isLessonWritten({ analytics, lessonId, releaseSetAside: !isShared });
  await endWritingStep({ ids: [writingId], state: isWritten ? "written" : "stopped" });

  if (!isWritten) {
    await reportFromWorkflow("A lesson a teacher's file asked for was held back", {
      tags: { "writing.id": writingId },
    });
  }
}

async function writeLanguage({
  language,
  lessonId,
  schoolId,
  stage,
  targetLanguage,
  writingId,
}: LanguageRun) {
  const ids = [writingId];

  if (lessonId) {
    const written = await isLessonWritten({ analytics: { schoolId, writingId }, lessonId });
    await endWritingStep({ ids, state: written ? "written" : "stopped" });

    if (!written) {
      await reportFromWorkflow("A lesson of a language was held back", {
        tags: { "writing.id": writingId },
      });
    }

    return;
  }

  await writeLanguageOutline({ language, schoolId, stage, targetLanguage, writingId });
  await endWritingStep({ ids, state: "written" });
}

/** The app's own writer, one run for each pair whoever asks. One that fails is started again with this run. */
async function writeLevelTest({ pair, schoolId, writingId }: LevelTestRun) {
  const { generationId } = await startLevelTestBank({
    analytics: { schoolId, writingId },
    pair,
    wait: "soon",
  });

  if (!(await waitForRun(generationId))) {
    throw new Error("The questions of a level check weren't written");
  }

  await endWritingStep({ ids: [writingId], state: "written" });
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
 * Writes what a school asked for: the lessons of an official item, its class and something to write, or some of
 * them, or one lesson from a teacher's own file. Everything it pays for is kept on its rows, so a run that takes over goes on from there.
 */
export async function writeContentWorkflow(key: WritingKey): Promise<void> {
  "use workflow";

  const begun = await beginWritingStep(key);

  if (!begun) {
    return;
  }

  if (begun.kind === "language") {
    await touchUntil({ ids: [begun.writingId], work: writeLanguage(begun) });
    return;
  }

  if (begun.kind === "levelTest") {
    await touchUntil({ ids: [begun.writingId], work: writeLevelTest(begun) });
    return;
  }

  if (begun.kind === "ownLesson") {
    await touchUntil({ ids: [begun.writingId], work: writeOwnLesson(begun) });
    return;
  }

  const { classPlan, lessons, writingTask } = begun;
  const ids = [classPlan, lessons, writingTask].flatMap((piece) => piece?.writingId ?? []);
  await touchUntil({ ids, work: writePieces({ ...begun, ids }) });
}
