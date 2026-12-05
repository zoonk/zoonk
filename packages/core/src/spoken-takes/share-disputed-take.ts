import "server-only";
import { type SpokenAudio } from "../library/language/_utils/hear-spoken-sentence";
import { type ShareDisputedTakeResult } from "./spoken-take-contract";

/**
 * Keeps the recording of the learner's own disputed take for staff to listen to, only when its
 * bytes are the ones that were graded. A repeat answers the same.
 */
export async function shareDisputedTake({
  audio,
  takeId,
}: {
  audio: SpokenAudio;
  takeId: string;
}): Promise<ShareDisputedTakeResult> {
  throw new Error(`Sharing ${audio.mediaType} for spoken take ${takeId} isn't built yet`);
}
