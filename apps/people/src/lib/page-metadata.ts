import { getOpenAddress } from "@zoonk/core/people/addresses/person-addresses";
import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { initialsOf } from "@zoonk/ui/lib/person-initials";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** The one address a page of theirs has: their own domain, or `name.zoonk.me`. */
export function getHost({ addresses }: PublicPerson): string {
  return getOpenAddress(addresses).label;
}

export function getUrl({ addresses }: PublicPerson, path = "/"): string {
  return new URL(path, getOpenAddress(addresses).url).toString();
}

/** Their photo in the browser's tab, or their initials: a page of theirs wears nothing of ours. */
function getIcon({ name, photoUrl }: PublicPerson): string {
  if (photoUrl) {
    return photoUrl;
  }

  const letters = escapeHtml(initialsOf(name));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#111113"/><text x="16" y="21" fill="#fff" font-family="system-ui,sans-serif" font-size="14" font-weight="600" text-anchor="middle">${letters}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** What a search result and a shared link show for one of somebody's pages. */
export function getPersonMetadata({
  description = null,
  path = "/",
  person,
  title,
}: {
  description?: string | null;
  path?: string;
  person: PublicPerson;
  /** What the page is about, before whose it is. Their first page is only their name. */
  title?: string;
}): Metadata {
  const url = getUrl(person, path);
  const words = description ?? person.line ?? person.place ?? person.name;
  const fullTitle = title ? `${title} · ${person.name}` : person.name;
  const image = { height: 630, url: getUrl(person, "/share-card"), width: 1200 };

  return {
    alternates: { canonical: url },
    description: words,
    icons: { icon: getIcon(person) },
    openGraph: {
      description: words,
      images: [image],
      locale: person.language,
      siteName: person.name,
      title: fullTitle,
      type: "profile",
      url,
    },
    robots: person.isSearchable ? undefined : { follow: false, index: false },
    title: fullTitle,
    twitter: { card: "summary_large_image" },
  };
}

export async function getMissingMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}
