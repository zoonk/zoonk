import { toCanvas, toJpeg } from "../page-lesson/read-picture";
import { drawMoment } from "./draw-moment";
import { openVideo } from "./open-video";

/** A frame can be asked for a moment past the last one a recording has. */
const BEFORE_END = 0.1;

/** One moment of a recording as a picture, at the size it was filmed. Null when it has none there. */
export async function takeStill({ at, file }: { at: number; file: Blob }): Promise<File | null> {
  const { VideoSampleSink } = await import("mediabunny");
  using video = await openVideo(file);

  if (!video) {
    return null;
  }

  const { track } = video;
  const last = Math.max(0, (await track.computeDuration()) - BEFORE_END);
  const sample = await new VideoSampleSink(track).getSample(Math.min(at, last));

  if (!sample) {
    return null;
  }

  const canvas = toCanvas({ height: sample.displayHeight, width: sample.displayWidth });
  drawMoment(sample, { canvas });
  return await toJpeg(canvas);
}
