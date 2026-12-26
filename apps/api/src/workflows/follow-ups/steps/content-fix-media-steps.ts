import { runUnderHold } from "@zoonk/ai/provenance/hold";
import {
  checkFixPicture,
  drawFixPicture,
  failFixMedia,
  listPendingFixMedia,
  planFixPicture,
  prepareFixClip,
  produceFixIdeaIcon,
  produceFixMarks,
  recordFixMedia,
  saveFixClip,
  storeFixPicture,
} from "@zoonk/core/content-fixes/prepare-content-fix-media";

/** Null for staff's changes, which are Zoonk's cost. */
type Held<Input> = Input & { holdId: string | null };

export async function listPendingFixMediaStep(fixId: string) {
  "use step";
  return listPendingFixMedia(fixId);
}

export async function prepareFixClipStep(input: Parameters<typeof prepareFixClip>[0]) {
  "use step";
  return prepareFixClip(input);
}

export async function saveFixClipStep(input: Parameters<typeof saveFixClip>[0]) {
  "use step";
  return saveFixClip(input);
}

export async function produceFixIdeaIconStep({
  holdId,
  ...input
}: Held<Parameters<typeof produceFixIdeaIcon>[0]>) {
  "use step";
  return runUnderHold(holdId, () => produceFixIdeaIcon(input));
}

export async function produceFixMarksStep(
  need: Parameters<typeof produceFixMarks>[0],
  holdId: string | null,
) {
  "use step";
  return runUnderHold(holdId, () => produceFixMarks(need));
}

export async function planFixPictureStep({
  holdId,
  ...input
}: Held<Parameters<typeof planFixPicture>[0]>) {
  "use step";
  return runUnderHold(holdId, () => planFixPicture(input));
}

export async function drawFixPictureStep({
  holdId,
  ...input
}: Held<Parameters<typeof drawFixPicture>[0]>) {
  "use step";
  return runUnderHold(holdId, () => drawFixPicture(input));
}

export async function checkFixPictureStep({
  holdId,
  ...input
}: Held<Parameters<typeof checkFixPicture>[0]>) {
  "use step";
  return runUnderHold(holdId, () => checkFixPicture(input));
}

export async function saveFixPictureStep(input: Parameters<typeof storeFixPicture>[0]) {
  "use step";
  const result = await storeFixPicture(input);
  return recordFixMedia({ fixId: input.fixId, key: result.key, result });
}

export async function recordFixMediaStep(input: Parameters<typeof recordFixMedia>[0]) {
  "use step";
  return recordFixMedia(input);
}

export async function failFixMediaStep(input: Parameters<typeof failFixMedia>[0]) {
  "use step";
  await failFixMedia(input);
}
