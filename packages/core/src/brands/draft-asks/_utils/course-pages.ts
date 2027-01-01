import { toAddressKey } from "../../documents/_utils/site-addresses";
import { type loadDocumentPages } from "../../documents/load-document-pages";
import { type SourcePage, listSections } from "../../material/order-pages";

type Document = Awaited<ReturnType<typeof loadDocumentPages>>[number];

/**
 * The pages of the course someone picked and the files they gave beside it, after the page where its
 * site introduces it (`index`), which can be where people start. A site's other courses aren't this one's.
 */
export function pickCoursePages(
  documents: readonly Document[],
  picked: string | null,
): { index: SourcePage | null; pages: SourcePage[] } {
  const sections = documents.flatMap(({ base, pages }) =>
    base ? listSections({ base, pages }) : [],
  );

  const section =
    sections.find(({ address }) => picked && toAddressKey(address) === toAddressKey(picked)) ??
    (sections.length === 1 ? sections[0] : undefined);

  if (!section) {
    return { index: null, pages: documents.flatMap(({ pages }) => pages) };
  }

  const ids = new Set(section.pageIds);

  const index = documents
    .flatMap(({ pages }) => pages)
    .find(({ url }) => url && toAddressKey(url) === toAddressKey(section.address));

  return {
    index: index ?? null,
    pages: [
      ...(index ? [index] : []),
      ...documents.flatMap(({ base, pages }) =>
        base ? pages.filter(({ id }) => ids.has(id)) : pages,
      ),
    ],
  };
}
