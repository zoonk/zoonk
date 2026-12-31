import "server-only";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { getPersonHref } from "@zoonk/learner-web/people/person-href";
import { type PersonTab } from "@zoonk/learner-web/people/person-tab-list";
import { SITE_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { type PersonParams, readPerson } from "./read-person";

/**
 * Where search engines send people: their own address while they have one, and else ours in the
 * language they published in.
 */
export function getPersonUrl({
  path,
  person: { addresses, language, username },
}: {
  path: string;
  person: Pick<PublicPerson, "addresses" | "language" | "username">;
}): string {
  return addresses.site
    ? new URL(path || "/", addresses.site.url).toString()
    : getLocalizedUrl({ href: `${getPersonHref(username)}${path}`, language });
}

/** `isPart` is for a page that only opens something on another one. */
export async function getPersonMetadata({
  description,
  isPart = false,
  path,
  person,
  title,
}: {
  description?: string | null;
  isPart?: boolean;
  path: string;
  person: PublicPerson | null;
  title?: string;
}): Promise<Metadata> {
  if (!person) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();
  const { isSearchable, line, name, now, username } = person;

  const headline =
    now &&
    t({
      description:
        "[job-at-company] Under somebody's name: their job and where. “Application engineer at Harbor Machines”.",
      message: "{title} at {placeName}",
      values: { placeName: now.placeName, title: now.title },
    });

  const words = [headline, line].filter(Boolean).join(". ");
  const card = `${SITE_URL}${getPersonHref(username)}/share-card`;

  return {
    alternates: { canonical: getPersonUrl({ path, person }) },
    description: description ?? (words || undefined),
    openGraph: { images: [card], title: title ? `${title} · ${name}` : name, type: "profile" },
    robots: { follow: isSearchable, index: isSearchable && !isPart },
    title: title ? `${title} · ${name}` : name,
    twitter: { card: "summary_large_image", images: [card] },
  };
}

async function getTabTitle(tab: PersonTab): Promise<string> {
  const t = await getExtracted();

  switch (tab) {
    case "experience":
      return t({
        description: "A tab on somebody's page: where they worked and studied.",
        message: "Experience",
      });
    case "projects":
      return t({
        description: "A tab on somebody's page: the work they made.",
        message: "Projects",
      });
    case "skills":
      return t({ description: "A tab on somebody's page: what they can do.", message: "Skills" });
    case "interests":
      return t({
        description: "A tab on somebody's page: what they like to read, watch, listen to and do.",
        message: "Interests",
      });
    default:
      return tab satisfies never;
  }
}

export async function getPersonTabMetadata({
  params,
  tab,
}: {
  params: PersonParams;
  tab: PersonTab;
}): Promise<Metadata> {
  const [title, { person }] = await Promise.all([getTabTitle(tab), readPerson(params)]);
  return getPersonMetadata({ path: `/${tab}`, person, title });
}
