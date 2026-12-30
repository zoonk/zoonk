import { z } from "zod";
import { RECORDING_LIMITS } from "./contract";

/** What a device sends of a recording: a small picture of each moment, never the video or its sound. */
const recordingFramesSchema = z.strictObject({
  frames: z
    .array(z.strictObject({ jpeg: z.base64().min(1), second: z.number().int().nonnegative() }))
    .min(1)
    .max(RECORDING_LIMITS.frames),
  /** How long the recording is. */
  seconds: z.number().positive().max(RECORDING_LIMITS.seconds),
});

export type RecordingFrames = z.infer<typeof recordingFramesSchema>;

export const FRAMES_CONTENT_TYPE = "application/json";

export function packFrames(recording: RecordingFrames): Blob {
  return new Blob([JSON.stringify(recording)], { type: FRAMES_CONTENT_TYPE });
}

/** Null for a file that isn't one. */
export function unpackFrames(bytes: Uint8Array): RecordingFrames | null {
  const text = new TextDecoder().decode(bytes);

  try {
    return recordingFramesSchema.safeParse(JSON.parse(text)).data ?? null;
    // oxlint-disable-next-line zoonk/no-silent-catch -- A file that isn't ours is refused, and its sender hears it.
  } catch {
    return null;
  }
}
