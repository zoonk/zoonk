let canvas: OffscreenCanvas | null = null;

/** A worker's one canvas, so a camera's frames don't each make their own. The frame is let go at once. */
export function takePixels(frame: ImageBitmap): ImageData | undefined {
  const { height, width } = frame;

  if (canvas?.width !== width || canvas.height !== height) {
    canvas = new OffscreenCanvas(width, height);
  }

  const context = canvas.getContext("2d", { willReadFrequently: true });
  context?.drawImage(frame, 0, 0);
  frame.close();

  return context?.getImageData(0, 0, width, height);
}
