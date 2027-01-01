import { type CropRectangle, type VideoSample } from "mediabunny";

/**
 * One moment of a video on a canvas, the right way up: a phone films on its side and says how it was
 * held, which the picture alone doesn't. The moment is let go of after.
 */
export function drawMoment(
  sample: VideoSample,
  { canvas, crop }: { canvas: OffscreenCanvas; crop?: CropRectangle },
): void {
  const context = canvas.getContext("2d");

  if (context) {
    sample.drawWithFit(context, { crop, fit: "fill" });
  }

  sample.close();
}
