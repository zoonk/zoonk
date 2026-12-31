import { type ContentFixMediaNeed } from "@zoonk/core/content-fixes/media-schema";
import { discardUnshownFileStep } from "../_shared/media-check-steps";
import { reportFromWorkflow } from "../_shared/workflow-report";
import { voiceClip } from "../audio/voice-clip";
import { holdFixMediaStep, settleHoldStep } from "../brands/steps/hold-steps";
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
async function preparePicture({ fixId, holdId }: Work, need: PictureNeed) {
  const first = await drawAndCheck({ findings: [], fixId, holdId, need });

  const { drawn, review } = first.review.usable
    ? first
    : await drawAndCheck({ findings: first.review.problems, fixId, holdId, need });

  if (!review.usable) {
    await failFixMediaStep({ fixId, need, problems: review.problems });
    return;
  }

  await saveFixPictureStep({ drawn, fixId, need });
}

/** A clip no voice could read fails the fix's need, which staff see on the fix. */
async function prepareClip(
  { fixId, holdId }: Work,
  need: Extract<ContentFixMediaNeed, { kind: "clip" }>,
) {
  const clip = await prepareFixClipStep({ fixId, need });

  if (!clip) {
    return;
  }

  const voiced = await voiceClip({ ...clip, ...(holdId && { analytics: { holdId } }) });

  if (voiced.status === "unvoiceable") {
    await failFixMediaStep({ fixId, need });
    return;
  }

  await saveFixClipStep({ candidate: voiced.candidate, fixId, need });
}

/** A new idea gets its icon as a new lesson's does: named first, then found or drawn. */
async function prepareIdeaIcon(
  { fixId, holdId }: Work,
  need: Extract<ContentFixMediaNeed, { kind: "ideaIcon" }>,
) {
  const { readers, request } = await nameFixIdeaIconStep({ fixId, holdId, need });

  const found =
    request &&
    (await findOrDrawIcons({
      ...(holdId && { analytics: { holdId } }),
      readers,
      requests: [request],
      runId: `content-fix:${fixId}:${need.key}`,
    }));

  await saveFixIdeaIconStep({ fixId, iconId: found?.icons[0]?.iconId ?? null, need });
}

async function prepareItem({ need, work }: { need: ContentFixMediaNeed; work: Work }) {
  const { fixId, holdId } = work;

  try {
    switch (need.kind) {
      case "clip":
        await prepareClip(work, need);
        return;
      case "picture":
        await preparePicture(work, need);
        return;
      case "ideaIcon":
        await prepareIdeaIcon(work, need);
        return;
      case "icon": {
        const result = await drawFixIconStep(need);

        await (result
          ? recordFixMediaStep({ fixId, key: need.key, result })
          : failFixMediaStep({
              fixId,
              need,
              problems: ["The image models refuse to draw this subject."],
            }));

        return;
      }
      case "marks": {
        const result = await produceFixMarksStep(need, holdId);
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

/** The follow-up that starts this placed the hold already, so asking again only finds it. */
export async function prepareContentFixMedia(fixId: string): Promise<void> {
  const payer = await holdFixMediaStep(fixId);

  if (payer.status === "waiting") {
    return;
  }

  const { holdId } = payer;

  try {
    await prepareAll({ fixId, holdId });
  } finally {
    if (holdId) {
      await settleHoldStep(holdId);
    }
  }
}

async function prepareAll(work: Work): Promise<void> {
  const needs = await listPendingFixMediaStep(work.fixId);
  // oxlint-disable-next-line zoonk/no-silent-catch -- The first failure is rethrown below, once every item has ended.
  const outcomes = await Promise.allSettled(needs.map((need) => prepareItem({ need, work })));
  const failure = outcomes.find((outcome) => outcome.status === "rejected");

  if (failure) {
    throw failure.reason;
  }
}
