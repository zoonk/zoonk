import "server-only";
import { dirname, join, sep } from "node:path";
import { type DocumentImage } from "./parse-document";

export const MAX_PAGE_EDGE = 1800;
const MAX_EMBEDDED_IMAGE_PIXELS = 40_000_000;
const PDF_RENDER_TIMEOUT_MS = 30_000;

// The workflow bundle can turn an imported loader's resolve call into a numeric module ID.
const { createRequire } = process.getBuiltinModule("node:module");
const require = createRequire(import.meta.url);

/** PDF.js loads a native canvas when imported, and the API's workflow route imports every step's code when a server starts. */
export async function openPdf(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const assets = dirname(require.resolve("pdfjs-dist/package.json"));

  return getDocument({
    cMapUrl: join(assets, "cmaps") + sep,
    data: bytes,
    maxImageSize: MAX_EMBEDDED_IMAGE_PIXELS,
    standardFontDataUrl: join(assets, "standard_fonts") + sep,
    stopAtErrors: true,
    wasmUrl: join(assets, "wasm") + sep,
  });
}

export async function renderPdfPage({
  bytes,
  index,
}: {
  bytes: Uint8Array;
  index: number;
}): Promise<DocumentImage | null> {
  const loading = await openPdf(bytes);

  try {
    const document = await loading.promise;
    const page = await document.getPage(index + 1);
    const { height, width } = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: MAX_PAGE_EDGE / Math.max(height, width) });

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- PDF.js uses its Node canvas factory here, whose methods its public types omit.
    const factory = document.canvasFactory as {
      create: (
        width: number,
        height: number,
      ) => {
        canvas: Parameters<typeof page.render>[0]["canvas"] & {
          toBuffer: (mediaType: "image/jpeg") => Buffer;
        };
      };
    };

    const { canvas } = factory.create(
      Math.max(1, Math.ceil(viewport.width)),
      Math.max(1, Math.ceil(viewport.height)),
    );

    const task = page.render({ canvas, viewport });
    const expired = Promise.withResolvers<boolean>();
    const timer = setTimeout(() => expired.resolve(false), PDF_RENDER_TIMEOUT_MS);

    const completed = await Promise.race([task.promise.then(() => true), expired.promise]).finally(
      () => clearTimeout(timer),
    );

    if (!completed) {
      task.cancel();
      return null;
    }

    return { data: canvas.toBuffer("image/jpeg").toString("base64"), mediaType: "image/jpeg" };
  } finally {
    await loading.destroy();
  }
}
