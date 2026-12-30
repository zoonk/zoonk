import { RECORDING_LIMITS } from "@zoonk/core/brands/draft-asks/contract";

/** Its short side: enough to read a button, and a tenth of what a phone films. */
const SHORT_SIDE = 480;
/** The model looks twice a second, so more only makes people wait. */
const FRAMES_PER_SECOND = 10;
const VIDEO_BITRATE = 400_000;
const VOICE_BITRATE = 32_000;

export type SmallCopy =
  | { copy: Blob; seconds: number; status: "ready" }
  /** `unreadable`: this browser can't open the video, or isn't on a secure page. */
  | { status: "tooLong" | "unreadable" };

function toSize({ height, width }: { height: number; width: number }) {
  const scale = Math.min(1, SHORT_SIDE / Math.min(height, width));
  // Encoders take even sizes alone.
  const even = (side: number) => Math.round((side * scale) / 2) * 2;
  return { height: even(height), width: even(width) };
}

/**
 * The recording as our AI watches it: small, with its sound, since what people say while they film
 * names things. Only this leaves the device, and the lesson's pictures come from the original.
 */
export async function toSmallCopy({
  file,
  onProgress,
}: {
  file: Blob;
  /** From 0 to 1. */
  onProgress: (share: number) => void;
}): Promise<SmallCopy> {
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    Quality,
    WebMOutputFormat,
    canEncodeVideo,
  } = await import("mediabunny");

  using input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();

  if (!track || !(await track.canDecode())) {
    return { status: "unreadable" };
  }

  const seconds = await track.computeDuration();

  if (seconds > RECORDING_LIMITS.seconds) {
    return { status: "tooLong" };
  }

  const isMp4 = await canEncodeVideo("avc");
  const target = new BufferTarget();

  const output = new Output({
    format: isMp4 ? new Mp4OutputFormat({ fastStart: "in-memory" }) : new WebMOutputFormat(),
    target,
  });

  const conversion = await Conversion.init({
    audio: {
      forceTranscode: true,
      numberOfChannels: 1,
      quality: new Quality({ bitrate: VOICE_BITRATE }),
    },
    input,
    output,
    showWarnings: false,
    video: {
      codec: isMp4 ? "avc" : "vp9",
      fit: "contain",
      forceTranscode: true,
      frameRate: FRAMES_PER_SECOND,
      quality: new Quality({ bitrate: VIDEO_BITRATE }),
      ...toSize({ height: await track.getDisplayHeight(), width: await track.getDisplayWidth() }),
    },
  });

  if (!conversion.isValid) {
    return { status: "unreadable" };
  }

  conversion.onProgress = onProgress;
  await conversion.execute();

  return target.buffer
    ? {
        copy: new Blob([target.buffer], { type: isMp4 ? "video/mp4" : "video/webm" }),
        seconds,
        status: "ready",
      }
    : { status: "unreadable" };
}
