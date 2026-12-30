import {
  deleteAskedRecording,
  draftAskedLanguage,
  draftAskedPage,
  failDraftAsk,
  openDraftAsk,
  readAskedPage,
  readAskedRecording,
  saveDraftedLanguage,
  saveDraftedPage,
} from "@zoonk/core/brands/draft-asks/draft-work";

export async function openDraftAskStep(askId: string) {
  "use step";

  return openDraftAsk(askId);
}

export async function readAskedRecordingStep(input: Parameters<typeof readAskedRecording>[0]) {
  "use step";

  return readAskedRecording(input);
}

export async function readAskedPageStep(askId: string) {
  "use step";

  return readAskedPage(askId);
}

export async function draftAskedPageStep(input: Parameters<typeof draftAskedPage>[0]) {
  "use step";

  return draftAskedPage(input);
}

export async function saveDraftedPageStep(input: Parameters<typeof saveDraftedPage>[0]) {
  "use step";

  await saveDraftedPage(input);
}

export async function draftAskedLanguageStep(input: Parameters<typeof draftAskedLanguage>[0]) {
  "use step";

  return draftAskedLanguage(input);
}

export async function saveDraftedLanguageStep(input: Parameters<typeof saveDraftedLanguage>[0]) {
  "use step";

  await saveDraftedLanguage(input);
}

export async function failDraftAskStep(input: Parameters<typeof failDraftAsk>[0]) {
  "use step";

  await failDraftAsk(input);
}

export async function deleteAskedRecordingStep(askId: string) {
  "use step";

  await deleteAskedRecording(askId);
}
