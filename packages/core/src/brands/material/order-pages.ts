import { readPathUnder } from "../../library/products/site-addresses";
import { toAddressKey } from "../documents/_utils/site-addresses";

/** A page of a site, or a file, which has no address. */
export type SourcePage = {
  id: string;
  /** The pages under it, in the order it lists them. */
  links: readonly string[];
  text: string;
  title: string;
  url: string | null;
};

/** Pages in the order their company lists them, each index right before its own. Others stay after. */
export function orderPages(pages: readonly SourcePage[]): SourcePage[] {
  const byKey = new Map(
    pages.flatMap((page) => (page.url ? [[toAddressKey(page.url), page]] : [])),
  );

  const ordered = new Set<SourcePage>();

  const shallowFirst = pages
    .filter(({ links }) => links.length > 0)
    .toSorted((one, other) => (one.url?.length ?? 0) - (other.url?.length ?? 0));

  const pending = [...shallowFirst].toReversed();

  for (let page = pending.pop(); page; page = pending.pop()) {
    if (!ordered.has(page)) {
      ordered.add(page);
      pending.push(...page.links.flatMap((url) => byKey.get(toAddressKey(url)) ?? []).toReversed());
    }
  }

  return [...ordered, ...pages.filter((page) => !ordered.has(page))];
}

export type SiteSection = { address: string; pageIds: string[]; title: string };

const LEAST_PAGES = 2;

const isUnder = (page: SourcePage, base: string) =>
  page.url !== null && Boolean(readPathUnder({ base, url: page.url }));

function toSectionTitle(folder: string, index: SourcePage | undefined): string {
  return index?.title ?? folder.replaceAll(/[-_]+/gu, " ").trim();
}

/** The folders of a site that each hold a course's worth of pages, for someone to pick from. */
export function listSections({
  base,
  pages,
}: {
  base: string;
  pages: readonly SourcePage[];
}): SiteSection[] {
  const folders = Map.groupBy(
    pages.filter((page) => isUnder(page, base)),
    ({ url }) => (readPathUnder({ base, url: url ?? "" }) ?? "").split("/").find(Boolean) ?? "",
  );

  const sections = [...folders].flatMap(([folder, own]) => {
    const address = new URL(
      `${new URL(base).pathname.replace(/\/$/u, "")}/${folder}`,
      base,
    ).toString();

    const index = own.find(({ url }) => url && toAddressKey(url) === toAddressKey(address));
    const lessons = own.filter((page) => page !== index);

    return lessons.length < LEAST_PAGES
      ? []
      : [{ address, pageIds: lessons.map(({ id }) => id), title: toSectionTitle(folder, index) }];
  });

  const [only, another] = sections;

  const inside = only && !another ? listSections({ base: only.address, pages }) : [];
  return inside.length > 0 ? inside : sections;
}
