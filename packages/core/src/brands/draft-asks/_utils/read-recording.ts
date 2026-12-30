import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { BufferSource, Input, MP4, WEBM } from "mediabunny";
import { RECORDING_LIMITS } from "../contract";

/** What cutting a recording at the limit can add to its length. */
const SLACK_SECONDS = 2;

/** How long the copy really is, whatever was said of it. Null for one no model should be sent. */
export async function readRecordingSeconds(bytes: Uint8Array): Promise<number | null> {
  using input = new Input({ formats: [MP4, WEBM], source: new BufferSource(bytes) });

  // oxlint-disable-next-line zoonk/no-silent-catch -- The person hears that this video can't be used.
  const { data: seconds } = await safeAsync(async () => {
    const track = await input.getPrimaryVideoTrack();
    return track ? track.computeDuration() : 0;
  });

  return seconds && seconds <= RECORDING_LIMITS.seconds + SLACK_SECONDS ? seconds : null;
}
