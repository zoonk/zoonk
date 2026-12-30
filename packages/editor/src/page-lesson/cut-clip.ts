import { MS_PER_SECOND } from "@zoonk/utils/date";
import { type ReadPicture, drawPicture, toJpeg } from "./read-picture";

export const MAX_CLIP_SECONDS = 10;
/** A short side a phone draws sharp; more only makes people wait. */
const MAX_CLIP_EDGE = 1280;
const CLIP_BITRATE = 2_000_000;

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
  start,
  stillAt,
}: {
  /** In seconds from the video's start, as are the other two. */
  end: number;
  file: File;
  start: number;
  stillAt: number;
}): Promise<CutClip | null> {
  const {
    ALL_FORMATS,
    BlobSource,
    BufferTarget,
    Conversion,
    Input,
    Mp4OutputFormat,
    Output,
    Quality,
    VideoSampleSink,
  } = await import("mediabunny");

  using input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();

  if (!track || !(await track.canDecode())) {
    return null;
  }

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });

  const size = fit({
    height: await track.getDisplayHeight(),
    width: await track.getDisplayWidth(),
  });

  const conversion = await Conversion.init({
    audio: { discard: true },
    input,
    output,
    showWarnings: false,
    trim: { end, start },
    video: {
      codec: "avc",
      fit: "contain",
      forceTranscode: true,
      quality: new Quality({ bitrate: CLIP_BITRATE }),
      ...size,
    },
  });

  const sample = await new VideoSampleSink(track).getSample(stillAt);

  if (!conversion.isValid || !sample) {
    sample?.close();
    return null;
  }

  const frame = sample.toCanvasImageSource();
  const canvas = drawPicture(frame, size);
  sample.close();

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
