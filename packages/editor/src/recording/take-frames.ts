import { FRAME_EDGES, RECORDING_LIMITS } from "@zoonk/core/brands/draft-asks/contract";
import { type RecordingFrames } from "@zoonk/core/brands/draft-asks/recording-frames";

/** Clear enough to read a button. */
const JPEG_QUALITY = 0.7;
const BYTES_AT_ONCE = 32_768;

export type TakenFrames =
  | { recording: RecordingFrames; status: "ready" }
  /** `unreadable`: this browser can't open the video, or isn't on a secure page. */
  | { status: "tooLong" | "unreadable" };

function toSize({ height, width }: { height: number; width: number }) {
  const scale = Math.min(
    1,
    FRAME_EDGES.short / Math.min(height, width),
    FRAME_EDGES.long / Math.max(height, width),
  );

  return { height: Math.round(height * scale), width: Math.round(width * scale) };
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const parts: string[] = [];

  // A picture's bytes don't fit in one call's arguments.
  for (let start = 0; start < bytes.length; start += BYTES_AT_ONCE) {
    parts.push(String.fromCodePoint(...bytes.subarray(start, start + BYTES_AT_ONCE)));
  }

  return btoa(parts.join(""));
}

/** Every second, or every other one when that's more than we look at. */
function toSeconds(duration: number): number[] {
  const every = Math.ceil(duration / RECORDING_LIMITS.frames);
  return Array.from({ length: Math.ceil(duration / every) }, (_, index) => index * every);
}

/**
 * A small picture of each moment of a recording, which is all our AI sees of it. The video and its
 * sound never leave the device.
 */
export async function takeFrames({
  file,
  onProgress,
}: {
  file: Blob;
  /** From 0 to 1. */
  onProgress: (share: number) => void;
}): Promise<TakenFrames> {
  const { ALL_FORMATS, BlobSource, Input, VideoSampleSink } = await import("mediabunny");
  using input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();

  if (!track || !(await track.canDecode())) {
    return { status: "unreadable" };
  }

  const duration = await track.computeDuration();

  if (duration > RECORDING_LIMITS.seconds) {
    return { status: "tooLong" };
  }

  const size = toSize({
    height: await track.getDisplayHeight(),
    width: await track.getDisplayWidth(),
  });

  const canvas = new OffscreenCanvas(size.width, size.height);
  const seconds = toSeconds(duration);
  const frames: RecordingFrames["frames"] = [];
  let index = 0;

  for await (const sample of new VideoSampleSink(track).samplesAtTimestamps(seconds)) {
    const second = seconds[index] ?? 0;
    index += 1;

    if (sample) {
      canvas
        .getContext("2d")
        ?.drawImage(sample.toCanvasImageSource(), 0, 0, size.width, size.height);

      sample.close();
      const jpeg = await canvas.convertToBlob({ quality: JPEG_QUALITY, type: "image/jpeg" });
      frames.push({ jpeg: await toBase64(jpeg), second });
    }

    onProgress(index / seconds.length);
  }

  return frames.length > 0
    ? { recording: { frames, seconds: duration }, status: "ready" }
    : { status: "unreadable" };
}
