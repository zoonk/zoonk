import { type NewsletterFilters } from "@/data/newsletter/list-newsletter-subscribers";
import { buildAdminHref } from "@/lib/admin-href";
import { readEnumQueryParam, readQueryParam } from "@/lib/query-param";
import { NewsletterSource } from "@zoonk/db/enums";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";

type SearchParams = Awaited<PageProps<"/newsletter">["searchParams"]>;

export const NEWSLETTER_SOURCE_LABELS: Record<NewsletterSource, string> = {
  app: "App",
  blog: "Blog",
  site: "Website",
};

export const NEWSLETTER_SOURCE_OPTIONS = Object.values(NewsletterSource).map((value) => ({
  label: NEWSLETTER_SOURCE_LABELS[value],
  value,
}));

export function parseNewsletterFilters(params: SearchParams): NewsletterFilters {
  return {
    language: readEnumQueryParam({ allowed: SUPPORTED_LOCALES, value: params.language }),
    search: readQueryParam(params.search),
    source: readEnumQueryParam({ allowed: Object.values(NewsletterSource), value: params.source }),
  };
}

export function getNewsletterQueryParams({ language, source }: NewsletterFilters) {
  return { language, source };
}

export function buildNewsletterHref<Path extends "/newsletter" | "/newsletter/export">(
  path: Path,
  filters: NewsletterFilters,
) {
  return buildAdminHref({
    params: { ...getNewsletterQueryParams(filters), search: filters.search },
    path,
  });
}
