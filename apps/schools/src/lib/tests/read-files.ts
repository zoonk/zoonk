import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

/** A printed page at about 200 dots an inch, which is what an office scanner makes. */
const PAGE_WIDTH = 1700;

async function* readPdf(file: File): AsyncGenerator<ImageBitmap | null> {
  const pdfjs = await import("pdfjs-dist");

  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();

  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const pdf = await task.promise;

  for (let number = 1; number <= pdf.numPages; number += 1) {
    // oxlint-disable-next-line no-await-in-loop -- One page in memory at a time: a class's pile is a hundred pages.
    const page = await pdf.getPage(number);
    const { width } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: PAGE_WIDTH / width });
    const canvas = new OffscreenCanvas(Math.round(viewport.width), Math.round(viewport.height));
    const context = canvas.getContext("2d");

    if (context) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await page.render({
        canvas: null,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- It draws the same on a canvas that's in no page.
        canvasContext: context as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;
    }

    yield context ? canvas.transferToImageBitmap() : null;
    page.cleanup();
  }

  await task.destroy();
}

/** Every page of what a scanner made, one at a time. Null for one that can't be opened. */
export async function* readFiles(files: readonly File[]): AsyncGenerator<ImageBitmap | null> {
  for (const file of files) {
    if (file.type === "application/pdf") {
      yield* readPdf(file);
    } else {
      // oxlint-disable-next-line no-await-in-loop -- One page in memory at a time.
      const { data, error } = await safeAsync(() => createImageBitmap(file));

      if (error) {
        logWarning("A picture of a test couldn't be opened:", error);
      }

      yield data;
    }
  }
}
