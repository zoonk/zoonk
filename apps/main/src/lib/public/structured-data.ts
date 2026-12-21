import { type JsonLdObject } from "@/components/public/json-ld";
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

export function itemListJsonLd({ items, name, url }: Named & { items: Named[] }): JsonLdObject {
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

export function faqJsonLd(
  questions: readonly { answer: string; question: string }[],
): JsonLdObject {
  return {
    "@context": SCHEMA_CONTEXT,
    "@type": "FAQPage",
    mainEntity: questions.map((item) => ({
      "@type": "Question",
      acceptedAnswer: { "@type": "Answer", text: item.answer },
      name: item.question,
    })),
  };
}
