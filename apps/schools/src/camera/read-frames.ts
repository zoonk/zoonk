import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

/** Three readings of a card make an answer, so this many a second is one in half a second. */
const MOST_A_SECOND = 6;
const FEWEST_MS = 1000 / MOST_A_SECOND;
/** At least as long resting as reading, so an old phone stays cool enough to hold through a class. */
const REST_SHARE = 1;

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Null until there's a picture. */
async function takeFrame(video: HTMLVideoElement): Promise<ImageBitmap | null> {
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0) {
    return null;
  }

  const { data, error } = await safeAsync(() => createImageBitmap(video));

  if (error) {
    logWarning("The camera had no picture this time:", error);
  }

  return data;
}

/** What a worker sees in one picture, which is gone once it's read. */
export function askWorker<Reading>(worker: Worker, frame: ImageBitmap): Promise<Reading> {
  return new Promise((resolve, reject) => {
    worker.addEventListener("message", ({ data }: MessageEvent<Reading>) => resolve(data), {
      once: true,
    });

    worker.addEventListener("error", (event) => reject(new Error(event.message)), { once: true });
    worker.postMessage(frame, [frame]);
  });
}

/**
 * Reads the camera's picture in a worker, one frame at a time, until it's told to stop. A frame is gone as
 * soon as it's read. Slower phones read fewer and rest as long as they work.
 */
export async function readFrames<Reading>({
  onReading,
  signal,
  video,
  worker,
}: {
  onReading: (reading: Reading, at: number) => void;
  signal: AbortSignal;
  video: HTMLVideoElement;
  worker: Worker;
}): Promise<void> {
  while (!signal.aborted) {
    const start = performance.now();
    // oxlint-disable-next-line no-await-in-loop -- One frame at a time: the next is taken once this one is read.
    const frame = await takeFrame(video);

    if (frame) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      const { data, error } = await safeAsync(() => askWorker<Reading>(worker, frame));

      if (error) {
        logWarning("A frame of the camera wasn't read:", error);
      } else if (!signal.aborted) {
        onReading(data, performance.now());
      }
    }

    const took = performance.now() - start;
    // oxlint-disable-next-line no-await-in-loop -- The rest between two frames.
    await wait(Math.max(took * REST_SHARE, FEWEST_MS - took));
  }
}
