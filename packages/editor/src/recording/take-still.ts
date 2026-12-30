import { drawPicture, toJpeg } from "../page-lesson/read-picture";

/** A frame can be asked for a moment past the last one a recording has. */
const BEFORE_END = 0.1;

/** One moment of a recording as a picture, at the size it was filmed. Null when it has none there. */
export async function takeStill({ at, file }: { at: number; file: Blob }): Promise<File | null> {
  const { ALL_FORMATS, BlobSource, Input, VideoSampleSink } = await import("mediabunny");
  using input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const track = await input.getPrimaryVideoTrack();

  if (!track || !(await track.canDecode())) {
    return null;
  }

  const last = Math.max(0, (await track.computeDuration()) - BEFORE_END);
  const sample = await new VideoSampleSink(track).getSample(Math.min(at, last));

  if (!sample) {
    return null;
  }

  const canvas = drawPicture(sample.toCanvasImageSource(), {
    height: sample.displayHeight,
    width: sample.displayWidth,
  });

  sample.close();
  return await toJpeg(canvas);
}
