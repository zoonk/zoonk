import { type ContentFixMediaNeed } from "@zoonk/core/content-fixes/media-schema";
import { discardUnshownFileStep } from "../_shared/media-check-steps";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { voiceClip } from "../audio/voice-clip";
import { holdFixMediaStep } from "../brands/steps/hold-steps";
import { underHold } from "../brands/under-hold";
import { findOrDrawIcons } from "../marks/find-or-draw-icons";
import {
  checkFixPictureStep,
  drawFixIconStep,
  drawFixPictureStep,
  failFixMediaStep,
  listPendingFixMediaStep,
  nameFixIdeaIconStep,
  planFixPictureStep,
  prepareFixClipStep,
  produceFixMarksStep,
  recordFixMediaStep,
  saveFixClipStep,
  saveFixIdeaIconStep,
  saveFixPictureStep,
} from "./steps/content-fix-media-steps";

type PictureNeed = Extract<ContentFixMediaNeed, { kind: "picture" }>;

type Work = { fixId: string; holdId: string | null };

async function drawAndCheck({
  findings,
  fixId,
  holdId,
  need,
}: {
  findings: string[];
  fixId: string;
  holdId: string | null;
  need: PictureNeed;
}) {
  const scene = await planFixPictureStep({ findings, holdId, need });
  const drawn = await drawFixPictureStep({ findings, fixId, holdId, need, scene });
  const review = await checkFixPictureStep({ drawn, holdId, need });

  if (!review.usable) {
    await discardUnshownFileStep({ url: drawn.file.url });
  }

  return { drawn, review };
}

/** Like a lesson's own picture, one its check rejects is drawn once more from what it found. */
async function preparePicture({ fixId, holdId }: Work, need: PictureNeed): Promise<boolean> {
  const first = await drawAndCheck({ findings: [], fixId, holdId, need });

  const { drawn, review } = first.review.usable
    ? first
    : await drawAndCheck({ findings: first.review.problems, fixId, holdId, need });

  if (!review.usable) {
    await failFixMediaStep({ fixId, need, problems: review.problems });
    return false;
  }

  return saveFixPictureStep({ drawn, fixId, need });
}

/** A clip no voice could read fails the fix's need, which staff see on the fix. */
async function prepareClip(
  { fixId, holdId }: Work,
  need: Extract<ContentFixMediaNeed, { kind: "clip" }>,
): Promise<boolean> {
  const clip = await prepareFixClipStep({ fixId, need });

  if (!clip) {
    return true;
  }

  const voiced = await voiceClip({ ...clip, ...(holdId && { analytics: { holdId } }) });

  if (voiced.status === "unvoiceable") {
    await failFixMediaStep({ fixId, need });
    return false;
  }

  return saveFixClipStep({ candidate: voiced.candidate, fixId, need });
}

/** A new idea gets its icon as a new lesson's does: named first, then found or drawn. */
async function prepareIdeaIcon(
  { fixId, holdId }: Work,
  need: Extract<ContentFixMediaNeed, { kind: "ideaIcon" }>,
): Promise<boolean> {
  const { readers, request } = await nameFixIdeaIconStep({ fixId, holdId, need });

  const found =
    request &&
    (await findOrDrawIcons({
      ...(holdId && { analytics: { holdId } }),
      readers,
      requests: [request],
      runId: `content-fix:${fixId}:${need.key}`,
    }));

  return saveFixIdeaIconStep({ fixId, iconId: found?.icons[0]?.iconId ?? null, need });
}

/** False when it couldn't be made, or its change was withdrawn and took nothing. */
async function prepareItem({
  need,
  work,
}: {
  need: ContentFixMediaNeed;
  work: Work;
}): Promise<boolean> {
  const { fixId, holdId } = work;

  try {
    switch (need.kind) {
      case "clip":
        return await prepareClip(work, need);
      case "picture":
        return await preparePicture(work, need);
      case "ideaIcon":
        return await prepareIdeaIcon(work, need);
      case "icon": {
        const result = await drawFixIconStep(need);

        if (!result) {
          const problems = ["The image models refuse to draw this subject."];
          await failFixMediaStep({ fixId, need, problems });
          return false;
        }

        return await recordFixMediaStep({ fixId, key: need.key, result });
      }
      case "marks": {
        const result = await produceFixMarksStep(need, holdId);
        return await recordFixMediaStep({ fixId, key: need.key, result });
      }
      default:
        return need satisfies never;
    }
  } catch (error) {
    await Promise.all([
      failFixMediaStep({ fixId, need }),
      reportFromWorkflow("Preparing a content fix's media failed", { error }),
    ]);

    return false;
  }
}

/** The follow-up that starts this placed the hold already, so asking again only finds it. */
export async function prepareContentFixMedia(fixId: string): Promise<void> {
  const payer = await holdFixMediaStep(fixId);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  await underHold(holdId, async (onMade) => {
    if (await prepareAll({ fixId, holdId })) {
      onMade();
    }
  });
}

/** Whether all of it is there, since a change waits for every one. */
async function prepareAll(work: Work): Promise<boolean> {
  const needs = await listPendingFixMediaStep(work.fixId);
  // oxlint-disable-next-line zoonk/no-silent-catch -- The first failure is rethrown below, once every item has ended.
  const outcomes = await Promise.allSettled(needs.map((need) => prepareItem({ need, work })));
  const failure = outcomes.find((outcome) => outcome.status === "rejected");

  if (failure) {
    throw failure.reason;
  }

  return outcomes.every((outcome) => outcome.status === "fulfilled" && outcome.value);
}
