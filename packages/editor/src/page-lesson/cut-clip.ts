import { toPartPixels } from "@zoonk/core/library/steps/contract/picture-part";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { drawMoment } from "../recording/draw-moment";
import { openVideo } from "../recording/open-video";
import { type ReadPicture, toCanvas, toJpeg } from "./read-picture";

export const MAX_CLIP_SECONDS = 10;
/** A short side a phone draws sharp; more only makes people wait. */
const MAX_CLIP_EDGE = 1280;
const CLIP_BITRATE = 2_000_000;
/** The last frame starts a little before its video ends. */
const BEFORE_END = 0.1;

export type CutClip = { clip: { durationMs: number; file: Blob }; still: ReadPicture };

function fit({ height, width }: { height: number; width: number }) {
  const scale = Math.min(1, MAX_CLIP_EDGE / Math.max(height, width));
  // Encoders take even sizes alone.
  const even = (side: number) => Math.round((side * scale) / 2) * 2;
  return { height: even(height), width: even(width) };
}

/**
 * A few seconds of a video, without its sound, and the picture that stands for it. All of it happens
 * on this device: the rest of the video never leaves it.
 */
export async function cutClip({
  end,
  file,
  part,
  start,
  stillAt,
}: {
  /** In seconds from the video's start, as are the other two. */
  end: number;
  file: Blob;
  /** All that's kept of its picture. */
  part?: PictureArea | null;
  start: number;
  stillAt: number;
}): Promise<CutClip | null> {
  const { BufferTarget, Conversion, Mp4OutputFormat, Output, Quality, VideoSampleSink } =
    await import("mediabunny");

  using video = await openVideo(file);

  if (!video) {
    return null;
  }

  const { input, track } = video;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });

  const whole = { height: await track.getDisplayHeight(), width: await track.getDisplayWidth() };
  const crop = part ? toPartPixels(part, whole) : undefined;
  const size = fit(crop ?? whole);

  const conversion = await Conversion.init({
    audio: { discard: true },
    input,
    output,
    showWarnings: false,
    trim: { end, start },
    video: {
      codec: "avc",
      crop,
      fit: "fill",
      forceTranscode: true,
      quality: new Quality({ bitrate: CLIP_BITRATE }),
      ...size,
    },
  });

  const at = Math.max(start, Math.min(stillAt, end - BEFORE_END));
  const sample = await new VideoSampleSink(track).getSample(at);

  if (!conversion.isValid || !sample) {
    sample?.close();
    return null;
  }

  const canvas = toCanvas(size);
  drawMoment(sample, { canvas, crop });

  const [still] = await Promise.all([toJpeg(canvas), conversion.execute()]);

  return target.buffer
    ? {
        clip: {
          durationMs: Math.round((end - start) * MS_PER_SECOND),
          file: new Blob([target.buffer], { type: "video/mp4" }),
        },
        still: { file: still, height: canvas.height, width: canvas.width },
      }
    : null;
}
