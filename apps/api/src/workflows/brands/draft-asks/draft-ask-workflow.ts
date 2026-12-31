import { type DraftAskKind, type DraftAskProblem } from "@zoonk/db/enums";
import { sleep } from "workflow";
import { settleHoldStep } from "../steps/hold-steps";
import {
  areAskedDocumentsReadStep,
  deleteAskedFramesStep,
  draftAskedLanguageStep,
  failDraftAskStep,
  openDraftAskStep,
  readAskedMaterialStep,
  readAskedRecordingStep,
  readLessonMaterialStep,
  saveAskedCourseStep,
  saveAskedLessonStep,
  saveDraftedLanguageStep,
  suggestAskedCourseStep,
  writeAskedLessonStep,
} from "./steps";

type Ask = { askId: string; holdId: string | null };
type Problem = { problem: DraftAskProblem; said?: string };

const LOOKS = 60;
const LOOK_EVERY = "5s";

/** A file added with the press is read by a run of its own, minutes for a long one. */
async function waitForDocuments(askId: string): Promise<Problem | null> {
  for (let look = 0; look < LOOKS; look += 1) {
    // oxlint-disable-next-line no-await-in-loop -- It looks again only once the wait is over.
    const read = await areAskedDocumentsReadStep(askId);

    if (read === true) {
      return null;
    }

    if (read !== false) {
      return read;
    }

    // oxlint-disable-next-line no-await-in-loop -- As above.
    await sleep(LOOK_EVERY);
  }

  return { problem: "unreadable" };
}

async function writeLesson(
  { askId, holdId }: Ask,
  read: (askId: string) => ReturnType<typeof readAskedMaterialStep>,
): Promise<Problem | null> {
  const material = await read(askId);

  if (material.status === "failed") {
    return material;
  }

  const written = await writeAskedLessonStep({ askId, holdId, material });

  if (written.status === "failed") {
    return written;
  }

  await saveAskedLessonStep({ askId, written });
  return null;
}

async function writeFromMaterial(ask: Ask): Promise<Problem | null> {
  return (await waitForDocuments(ask.askId)) ?? writeLesson(ask, readAskedMaterialStep);
}

async function suggestCourse(ask: Ask): Promise<Problem | null> {
  const unread = await waitForDocuments(ask.askId);

  if (unread) {
    return unread;
  }

  const suggested = await suggestAskedCourseStep(ask);

  if (suggested.status === "failed") {
    return suggested;
  }

  await saveAskedCourseStep({ askId: ask.askId, outline: suggested.outline });
  return null;
}

async function draftLanguage(ask: Ask): Promise<Problem | null> {
  const drafted = await draftAskedLanguageStep(ask);

  if (drafted.status === "failed") {
    return drafted;
  }

  await saveDraftedLanguageStep({ askId: ask.askId, draft: drafted.draft });
  return null;
}

async function readRecording(ask: Ask): Promise<Problem | null> {
  const read = await readAskedRecordingStep(ask);
  return read.status === "failed" ? read : null;
}

const DRAFTERS: Record<DraftAskKind, (ask: Ask) => Promise<Problem | null>> = {
  course: suggestCourse,
  language: draftLanguage,
  lesson: (ask) => writeLesson(ask, readLessonMaterialStep),
  material: writeFromMaterial,
  recording: readRecording,
};

/** Drafts the one lesson, or suggests the one course, someone at a company pressed for. Nothing it makes is live. */
export async function draftAskWorkflow({ askId }: { askId: string }): Promise<void> {
  "use workflow";

  const ask = await openDraftAskStep(askId);

  if (!ask) {
    return;
  }

  const { holdId, kind } = ask;

  try {
    const failure = await DRAFTERS[kind]({ askId, holdId });

    if (failure) {
      await failDraftAskStep({ askId, problem: failure.problem, said: failure.said });
    }
  } catch (error) {
    await failDraftAskStep({ askId, problem: "broke" });
    throw error;
  } finally {
    await Promise.all([
      kind === "recording" ? deleteAskedFramesStep(askId) : null,
      holdId ? settleHoldStep(holdId) : null,
    ]);
  }
}
