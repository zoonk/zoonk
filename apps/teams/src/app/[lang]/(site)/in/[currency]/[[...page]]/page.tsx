import { NotFoundScreen } from "@/components/not-found-screen";
import { SITE_PAGES } from "@/lib/site-pages";
import { OTHER_CURRENCIES, SITE_PATHS } from "@/lib/site-paths";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/in/[currency]/[[...page]]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return OTHER_CURRENCIES.flatMap((currency) =>
    SITE_PATHS.map((path) => ({ currency, page: path.split("/").filter(Boolean) })),
  );
}

async function readParams({ params }: Pick<Props, "params">) {
  const asked = await params;
  const currency = OTHER_CURRENCIES.find((other) => other === asked.currency);
  const path = SITE_PATHS.find((sitePath) => sitePath === `/${asked.page?.join("/") ?? ""}`);

  return currency && path ? { currency, ...SITE_PAGES[path] } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await readParams({ params });
  return page ? page.getMetadata(page.currency) : getNotFoundMetadata();
}

/** What `page-routes.ts` serves at a page's own address to a visitor who'd pay in another currency than the default. */
export default async function PageInCurrency({ params }: Props) {
  const page = await readParams({ params });

  if (!page) {
    return (
      <NotFoundPage>
        <NotFoundScreen />
      </NotFoundPage>
    );
  }

  const { Page, currency } = page;
  return <Page currency={currency} />;
}
