import { type DraftAskProblem } from "@zoonk/db/enums";
import { settleHoldStep } from "../steps/hold-steps";
import {
  deleteAskedRecordingStep,
  draftAskedLanguageStep,
  draftAskedPageStep,
  failDraftAskStep,
  openDraftAskStep,
  readAskedPageStep,
  readAskedRecordingStep,
  saveDraftedLanguageStep,
  saveDraftedPageStep,
} from "./steps";

type Ask = { askId: string; holdId: string | null };

async function draftPage({ askId, holdId }: Ask): Promise<DraftAskProblem | null> {
  const page = await readAskedPageStep(askId);

  if (page.status === "failed") {
    return page.problem;
  }

  const drafted = await draftAskedPageStep({ askId, holdId, page });

  if (drafted.status === "failed") {
    return drafted.problem;
  }

  await saveDraftedPageStep({ askId, lesson: drafted.lesson, pictureIds: page.pictureIds });
  return null;
}

async function draftLanguage(ask: Ask): Promise<DraftAskProblem | null> {
  const drafted = await draftAskedLanguageStep(ask);

  if (drafted.status === "failed") {
    return drafted.problem;
  }

  await saveDraftedLanguageStep({ askId: ask.askId, draft: drafted.draft });
  return null;
}

async function readRecording(ask: Ask): Promise<DraftAskProblem | null> {
  const read = await readAskedRecordingStep(ask);
  return read.status === "failed" ? read.problem : null;
}

const DRAFTERS = { language: draftLanguage, page: draftPage, recording: readRecording };

/** Drafts the one lesson someone at a company pressed for. Nothing it makes is live. */
export async function draftAskWorkflow({ askId }: { askId: string }): Promise<void> {
  "use workflow";

  const ask = await openDraftAskStep(askId);

  if (!ask) {
    return;
  }

  const { holdId, kind } = ask;

  try {
    const problem = await DRAFTERS[kind]({ askId, holdId });

    if (problem) {
      await failDraftAskStep({ askId, problem });
    }
  } catch (error) {
    await failDraftAskStep({ askId, problem: "broke" });
    throw error;
  } finally {
    await Promise.all([
      kind === "recording" ? deleteAskedRecordingStep(askId) : null,
      holdId ? settleHoldStep(holdId) : null,
    ]);
  }
}
