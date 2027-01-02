import { NotFoundPage } from "@/components/not-found-page";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { GuideLink } from "@/docs/docs-link";
import { DOC_SLUGS } from "@/docs/slugs";
import { getAppLocale } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { readDoc } from "@zoonk/page-markdown/read-doc";
import { NotFoundStatus } from "@zoonk/ui/components/not-found-status";
import { DocPage } from "@zoonk/ui/components/site-docs";
import { FIRST_DOC, findDocSlug, getDocMetadata, getDocPath } from "@zoonk/ui/lib/site-docs";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type Metadata, type Route } from "next";
import { getExtracted } from "next-intl/server";
import "./docs.css";

type Props = PageProps<"/[lang]/docs/[[...page]]">;

export const ensureStatic = "navigation";

/** All one static answer, so it reads its address outside any boundary, which would put a skeleton in the HTML. */
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return DOC_SLUGS.map((slug) => ({ page: slug === FIRST_DOC ? [] : [slug] }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  const slug = findDocSlug(DOC_SLUGS, page);

  if (!slug) {
    const t = await getExtracted();
    return { robots: { follow: false, index: false }, title: t("Page not found") };
  }

  return getDocMetadata({ markdown: await readDoc(slug), site: BRANDS_URL, slug });
}

export default async function Page({ params }: Props) {
  const { page } = await params;
  const slug = findDocSlug(DOC_SLUGS, page);

  if (!slug) {
    return (
      <>
        <NotFoundPage />
        <NotFoundStatus />
      </>
    );
  }

  const [index, locale, markdown] = await Promise.all([
    readDoc(FIRST_DOC),
    getAppLocale(),
    readDoc(slug),
  ]);

  return (
    <DocPage
      current={slug}
      footer={<SiteFooter />}
      header={<SiteHeader current="docs" tone="paper" />}
      index={index}
      link={GuideLink}
      markdown={markdown}
      paths={DOC_SLUGS.map((other) => {
        const href = getDocPath(other);
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `href` is typed, and its language in front is plain text.
        return getPathname({ href, locale }) as Route;
      })}
      slugs={DOC_SLUGS}
    />
  );
}
