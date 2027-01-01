import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { type JsonLdObject } from "@zoonk/ui/components/json-ld";
import { SITE_URL } from "@zoonk/utils/url";

const SCHEMA_CONTEXT = "https://schema.org";

type Named = { name: string; url: string };

const PROVIDER: JsonLdObject = { "@type": "Organization", name: "Zoonk", sameAs: SITE_URL };

export function breadcrumbJsonLd(items: Named[]): JsonLdObject {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      item: item.url,
      name: item.name,
      position: index + 1,
    })),
  };
}

/** Who the company is, and its own pages elsewhere. */
export function brandJsonLd({
  brand: { domain, line, links, logo, name },
  url,
}: {
  brand: {
    domain: string | null;
    line: string | null;
    links: readonly string[];
    logo: string | null;
    name: string;
  };
  url: string;
}): JsonLdObject {
  const pages = [...(domain ? [`https://${domain}`] : []), ...links];

  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "Organization",
    description: line ?? undefined,
    logo: logo ?? undefined,
    name,
    sameAs: pages.length > 0 ? pages : undefined,
    url,
  };
}

/** Whose page it is, as they chose to show themselves. */
export function personJsonLd({
  person: { line, links, name, now, photoUrl },
  url,
}: {
  person: Pick<PublicPerson, "line" | "links" | "name" | "now" | "photoUrl">;
  url: string;
}): JsonLdObject {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "ProfilePage",
    mainEntity: {
      "@type": "Person",
      description: line ?? undefined,
      image: photoUrl ?? undefined,
      jobTitle: now?.title,
      name,
      sameAs: links.length > 0 ? links.map((link) => link.url) : undefined,
      url,
      worksFor: now ? { "@type": "Organization", name: now.placeName } : undefined,
    },
    url,
  };
}

export function courseJsonLd({
  description,
  language,
  levels,
  name,
  url,
}: Named & { description: string; language: string; levels: string[] }): JsonLdObject {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "Course",
    description,
    educationalLevel: levels.length > 0 ? levels : undefined,
    inLanguage: language,
    isAccessibleForFree: true,
    name,
    provider: PROVIDER,
    url,
  };
}

/** An item with no page of its own yet is listed by its name alone. */
export function itemListJsonLd({
  items,
  name,
  url,
}: Named & { items: (Pick<Named, "name"> & Partial<Named>)[] }): JsonLdObject {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "ItemList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      name: item.name,
      position: index + 1,
      url: item.url,
    })),
    name,
    numberOfItems: items.length,
    url,
  };
}

export function lessonJsonLd({
  course,
  description,
  language,
  level,
  name,
  teaches,
  url,
}: Named & {
  course: Named;
  description: string;
  language: string;
  level: string;
  teaches: string[];
}): JsonLdObject {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "LearningResource",
    description,
    educationalLevel: level,
    inLanguage: language,
    isAccessibleForFree: true,
    isPartOf: { "@type": "Course", name: course.name, url: course.url },
    learningResourceType: "Lesson",
    name,
    provider: PROVIDER,
    teaches: teaches.length > 0 ? teaches : undefined,
    url,
  };
}

export const HOME_JSON_LD: JsonLdObject[] = [
  { "@context": SCHEMA_CONTEXT, "@type": "WebSite", name: "Zoonk", url: `${SITE_URL}/` },
  {
    "@context": SCHEMA_CONTEXT,
    "@type": "Organization",
    logo: `${SITE_URL}/apple-icon.png`,
    name: "Zoonk",
    url: `${SITE_URL}/`,
  },
];
