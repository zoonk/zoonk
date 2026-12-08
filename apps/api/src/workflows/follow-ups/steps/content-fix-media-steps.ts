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
} from "@zoonk/core/staff/content-fixes/prepare-content-fix-media";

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
  await saveFixClip(input);
}

export async function produceFixIdeaIconStep(input: Parameters<typeof produceFixIdeaIcon>[0]) {
  "use step";
  return produceFixIdeaIcon(input);
}

export async function produceFixMarksStep(need: Parameters<typeof produceFixMarks>[0]) {
  "use step";
  return produceFixMarks(need);
}

export async function planFixPictureStep(input: Parameters<typeof planFixPicture>[0]) {
  "use step";
  return planFixPicture(input);
}

export async function drawFixPictureStep(input: Parameters<typeof drawFixPicture>[0]) {
  "use step";
  return drawFixPicture(input);
}

export async function checkFixPictureStep(input: Parameters<typeof checkFixPicture>[0]) {
  "use step";
  return checkFixPicture(input);
}

export async function saveFixPictureStep(input: Parameters<typeof storeFixPicture>[0]) {
  "use step";
  const result = await storeFixPicture(input);
  await recordFixMedia({ fixId: input.fixId, key: result.key, result });
}

export async function recordFixMediaStep(input: Parameters<typeof recordFixMedia>[0]) {
  "use step";
  await recordFixMedia(input);
}

export async function failFixMediaStep(input: Parameters<typeof failFixMedia>[0]) {
  "use step";
  await failFixMedia(input);
}
