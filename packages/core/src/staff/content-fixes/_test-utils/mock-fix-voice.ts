import { voiceClipLikeWorkflow } from "../../../audio/_test-utils/clip-voice";
import { prepareFixClip, saveFixClip } from "../prepare-content-fix-media";

/** What the content-fix workflow does for a clip, without its checks. */
export async function recordFixClip({
  fixId,
  need,
}: Parameters<typeof prepareFixClip>[0]): Promise<void> {
  const clip = await prepareFixClip({ fixId, need });

  if (clip) {
    await saveFixClip({ candidate: await voiceClipLikeWorkflow(clip), fixId, need });
  }
}
