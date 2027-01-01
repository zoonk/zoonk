import { toAddressKey } from "../../documents/_utils/site-addresses";
import { type loadDocumentPages } from "../../documents/load-document-pages";
import { type SourcePage, listSections } from "../../material/order-pages";

type Document = Awaited<ReturnType<typeof loadDocumentPages>>[number];

/**
 * The pages of the course someone picked, the files they gave beside it, and the page where its site
 * introduces it. A site's other courses aren't this one's.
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
  const pages = documents.flatMap((document) => document.pages);
  const index = pages.find(({ url }) => url && toAddressKey(url) === toAddressKey(section.address));

  return {
    index: index ?? null,
    pages: documents.flatMap(({ base, pages: own }) =>
      base ? own.filter(({ id }) => ids.has(id)) : own,
    ),
  };
}
