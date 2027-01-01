import { toAddressKey } from "../../documents/_utils/site-addresses";
import { type loadDocumentPages } from "../../documents/load-document-pages";
import { type SourcePage, listSections } from "../../material/order-pages";

type Document = Awaited<ReturnType<typeof loadDocumentPages>>[number];

/** The pages of the course someone picked on a site, and the one where the site introduces it. */
export function pickCoursePages(
  { base, pages }: Document,
  picked: string | null,
): { index: SourcePage | null; pages: SourcePage[] } {
  const sections = base ? listSections({ base, pages }) : [];

  const section =
    sections.find(({ address }) => picked && toAddressKey(address) === toAddressKey(picked)) ??
    (sections.length === 1 ? sections[0] : undefined);

  if (!section) {
    return { index: null, pages };
  }

  const ids = new Set(section.pageIds);
  const index = pages.find(({ url }) => url && toAddressKey(url) === toAddressKey(section.address));
  return { index: index ?? null, pages: pages.filter(({ id }) => ids.has(id)) };
}
