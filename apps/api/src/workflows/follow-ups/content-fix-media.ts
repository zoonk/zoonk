import { type ContentFixMediaNeed } from "@zoonk/core/staff/content-fixes/media-schema";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { voiceClip } from "../audio/voice-clip";
import {
  checkFixPictureStep,
  drawFixPictureStep,
  failFixMediaStep,
  listPendingFixMediaStep,
  planFixPictureStep,
  prepareFixClipStep,
  produceFixIdeaIconStep,
  produceFixMarksStep,
  recordFixMediaStep,
  saveFixClipStep,
  saveFixPictureStep,
} from "./steps/content-fix-media-steps";

async function preparePicture(
  fixId: string,
  need: Extract<ContentFixMediaNeed, { kind: "picture" }>,
) {
  const scene = await planFixPictureStep(need);
  const drawn = await drawFixPictureStep({ need, scene });

  if (!(await checkFixPictureStep({ drawn, need, scene }))) {
    await failFixMediaStep({ fixId, need });
    return;
  }

  await saveFixPictureStep({ drawn, fixId, need, scene });
}

/** A clip no voice could read fails the fix's need, which staff see on the fix. */
async function prepareClip(fixId: string, need: Extract<ContentFixMediaNeed, { kind: "clip" }>) {
  const clip = await prepareFixClipStep({ fixId, need });

  if (!clip) {
    return;
  }

  const voiced = await voiceClip(clip);

  if (voiced.status === "unvoiceable") {
    await failFixMediaStep({ fixId, need });
    return;
  }

  await saveFixClipStep({ candidate: voiced.candidate, fixId, need });
}

async function prepareItem({ fixId, need }: { fixId: string; need: ContentFixMediaNeed }) {
  try {
    switch (need.kind) {
      case "clip":
        await prepareClip(fixId, need);
        return;
      case "picture":
        await preparePicture(fixId, need);
        return;
      case "ideaIcon": {
        const result = await produceFixIdeaIconStep({ fixId, media: need });
        await recordFixMediaStep({ fixId, key: need.key, result });
        return;
      }
      case "marks": {
        const result = await produceFixMarksStep(need);
        await recordFixMediaStep({ fixId, key: need.key, result });
        return;
      }
      default:
        return need satisfies never;
    }
  } catch (error) {
    await Promise.all([
      failFixMediaStep({ fixId, need }),
      reportFromWorkflow("Preparing a content fix's media failed", { error }),
    ]);
  }
}

export async function prepareContentFixMedia(fixId: string): Promise<void> {
  const needs = await listPendingFixMediaStep(fixId);
  // oxlint-disable-next-line zoonk/no-silent-catch -- The first failure is rethrown below, once every item has ended.
  const outcomes = await Promise.allSettled(needs.map((need) => prepareItem({ fixId, need })));
  const failure = outcomes.find((outcome) => outcome.status === "rejected");

  if (failure) {
    throw failure.reason;
  }
}
