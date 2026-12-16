import "server-only";
import { type OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { openPdf } from "./render-pdf-page";
import { PAGE_BREAK } from "./source-contract";
import { hasWords } from "./source-read-status";

export const MAX_VISUAL_PAGES = 40;

function listImagePaintOperators(ops: typeof OPS): Set<number> {
  return new Set<number>([
    ops.paintImageMaskXObject,
    ops.paintImageMaskXObjectGroup,
    ops.paintImageXObject,
    ops.paintInlineImageXObject,
    ops.paintInlineImageXObjectGroup,
    ops.paintImageXObjectRepeat,
    ops.paintImageMaskXObjectRepeat,
    ops.paintSolidColorImageMask,
  ]);
}

export async function findPdfImagePages({
  bytes,
  text,
}: {
  bytes: Uint8Array;
  text: string;
}): Promise<number[]> {
  const candidates = text
    .split(PAGE_BREAK)
    .flatMap((page, index) => (hasWords(page) ? [] : [index]));

  if (candidates.length === 0) {
    return [];
  }

  // PDF.js takes ownership of the buffer, which the upload still needs for hashing.
  const [pdfjs, loading] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    openPdf(new Uint8Array(bytes)),
  ]);

  const imagePaintOperators = listImagePaintOperators(pdfjs.OPS);

  try {
    const document = await loading.promise;
    const imagePages: number[] = [];

    // oxlint-disable no-await-in-loop -- Stop examining pages once the reading allocation is full.
    for (const index of candidates) {
      const page = await document.getPage(index + 1);
      const { fnArray } = await page.getOperatorList();

      if (fnArray.some((op) => imagePaintOperators.has(op))) {
        imagePages.push(index);
      }

      if (imagePages.length === MAX_VISUAL_PAGES) {
        break;
      }
    }
    // oxlint-enable no-await-in-loop

    return imagePages;
  } finally {
    await loading.destroy();
  }
}
