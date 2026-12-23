import { z } from "zod";
import { type ParsedDocument } from "../parse-document";
import { PAGE_BREAK, type SourceStructure } from "../source-contract";
import { hasWords } from "../source-read-status";

export const pageReadingsSchema = z.array(z.object({ index: z.int(), text: z.string() }));

export type PageReading = z.infer<typeof pageReadingsSchema>[number];

export function withPageReadings({ pages, text }: { pages: PageReading[]; text: string | null }) {
  const byIndex = new Map(pages.map((page) => [page.index, page.text]));

  return (text ?? "")
    .split(PAGE_BREAK)
    .map((page, index) => byIndex.get(index) ?? page)
    .join(PAGE_BREAK);
}

export function documentStructure(parsed: ParsedDocument): SourceStructure {
  return {
    images: parsed.images.length,
    pages: parsed.pages,
    topic: null,
    ...(parsed.visualPages && {
      ...(hasWords(parsed.text) && { mixedPdf: true }),
      visualPages: parsed.visualPages,
    }),
  };
}
