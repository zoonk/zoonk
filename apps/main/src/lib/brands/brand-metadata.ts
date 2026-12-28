import "server-only";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { type Metadata } from "next";

/**
 * A page about a company, at its own address. `isIndexed` is false for one with nothing on it yet,
 * and for one the company's own site already has, which search engines show instead.
 */
export function getBrandPageMetadata({
  canonical,
  description,
  href,
  isIndexed,
  language,
  title,
}: {
  /** The page this one is a part of, for one that only narrows it. */
  canonical?: string;
  description?: string | null;
  href: string;
  isIndexed: boolean;
  language: string;
  title: string;
}): Metadata {
  return {
    alternates: { canonical: getLocalizedUrl({ href: canonical ?? href, language }) },
    description: description ?? undefined,
    robots: { follow: true, index: isIndexed },
    title,
  };
}
