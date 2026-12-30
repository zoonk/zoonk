import { SiteBody, SiteDocument } from "@/app/site-document";
import { toCompany } from "@/lib/site";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { type Metadata, type Viewport } from "next";

export const ensureStatic = "shell";

/** Browsers let the on-screen keyboard cover the page; this shrinks the page instead, so a screen's action bar stays above it. */
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

/** A page nobody has claimed never shows up in a search engine or a shared link's preview. */
export async function generateMetadata(): Promise<Metadata> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return { robots: { follow: false, index: false }, title: site?.name };
  }

  const { logo: icon } = toCompany(site);

  return {
    icons: icon ? { icon } : undefined,
    metadataBase: new URL(`https://${site.canonicalHost}`),
    openGraph: { siteName: site.name, type: "website" },
    title: { default: site.name, template: `%s | ${site.name}` },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[host]/[lang]">) {
  // A file this app lacks (`/sounds/x.wav`) skips the proxy and reads as a host and a language, which this refuses.
  const locale = await getAppLocale();

  return (
    <SiteDocument locale={locale}>
      <SiteBody locale={locale}>{children}</SiteBody>
    </SiteDocument>
  );
}

/** Every company's pages share this one value; the proxy puts it in the path. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ host: "site", lang: locale }));
}
