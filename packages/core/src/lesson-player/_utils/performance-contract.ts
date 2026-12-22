import { z } from "zod";
import { MAX_SPOKEN_AUDIO_BYTES } from "../../library/language/take-size";

const BYTES_PER_GROUP = 3;
const BASE64_GROUP_SIZE = 4;
const MAX_ENCODED_TAKE = Math.ceil(MAX_SPOKEN_AUDIO_BYTES / BYTES_PER_GROUP) * BASE64_GROUP_SIZE;

export const recordingSchema = z
  .string()
  .min(1)
  .max(MAX_ENCODED_TAKE)
  .optional()
  .describe(
    "Base64 of up to 30 seconds of WebM Opus or MP4 AAC, only for record. Discarded after transcription.",
  );
