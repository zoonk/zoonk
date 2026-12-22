import {
  PAGE_SHARE_CARD_PATHS,
  createPageOpenGraphImage,
} from "@/lib/metadata/page-opengraph-image";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { DEFAULT_LOCALE, isValidLocale } from "@zoonk/utils/locale";

/**
 * Vercel bundles routes with the same limits into one function; a limit of the share cards' own
 * keeps sharp, `next/og` and their fonts out of the function the app's API routes run in. A card
 * draws in well under a second.
 */
export const maxDuration = 10;

/** These pages change only with a release, so each card is drawn once, at build. */
export function generateStaticParams() {
  return routing.locales.flatMap((lang) =>
    PAGE_SHARE_CARD_PATHS.map((path) => ({ lang, page: path.split("/").filter(Boolean) })),
  );
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/share-card/[...page]">,
) {
  const { lang, page } = await params;
  const locale = isValidLocale(lang) ? lang : DEFAULT_LOCALE;
  const card = await createPageOpenGraphImage({ locale, path: page.join("/") });

  return card ?? new Response(null, { status: 404 });
}
