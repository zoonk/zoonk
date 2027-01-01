import { toAddressKey } from "../../documents/_utils/site-addresses";
import { type loadDocumentPages } from "../../documents/load-document-pages";
import { type SourcePage, listSections } from "../../material/order-pages";

type Document = Awaited<ReturnType<typeof loadDocumentPages>>[number];

type CoursePages = {
  /** What else someone linked beside it, such as the company's docs. */
  beside: SourcePage[];
  index: SourcePage | null;
  pages: SourcePage[];
};

/**
 * The pages of the course someone picked and the files they gave beside it, after the page where its
 * site introduces it (`index`), which can be where people start. A site's other courses aren't this one's.
 */
export function pickCoursePages(
  documents: readonly Document[],
  picked: string | null,
): CoursePages {
  const sections = documents.flatMap(({ base, pages }) =>
    base ? listSections({ base, pages }) : [],
  );

  const section =
    sections.find(({ address }) => picked && toAddressKey(address) === toAddressKey(picked)) ??
    (sections.length === 1 ? sections[0] : undefined);

  if (!section) {
    return { beside: [], index: null, pages: documents.flatMap(({ pages }) => pages) };
  }

  const ids = new Set(section.pageIds);

  const index = documents
    .flatMap(({ pages }) => pages)
    .find(({ url }) => url && toAddressKey(url) === toAddressKey(section.address));

  return {
    beside: documents.flatMap(({ base, pages }) =>
      base && !pages.some(({ id }) => ids.has(id)) ? pages : [],
    ),
    index: index ?? null,
    pages: [
      ...(index ? [index] : []),
      ...documents.flatMap(({ base, pages }) =>
        base ? pages.filter(({ id }) => ids.has(id)) : pages,
      ),
    ],
  };
}

/** As many of what's beside a course as it has room for, those its own pages link to first. */
export function fitBeside({ beside, pages }: CoursePages, most: number): SourcePage[] {
  const room = Math.max(0, most - pages.length);
  const linked = new Set(pages.flatMap(({ links }) => links.map((link) => toAddressKey(link))));

  return beside.length <= room
    ? beside
    : beside.filter(({ url }) => url && linked.has(toAddressKey(url))).slice(0, room);
}
