import { NotFoundPage } from "@/components/not-found-page";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { readDoc } from "@/docs/docs";
import { GuideLink } from "@/docs/docs-link";
import { DOC_SLUGS } from "@/docs/slugs";
import { getAppLocale } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { LoadDocs } from "@zoonk/ui/components/load-docs";
import { NotFoundStatus } from "@zoonk/ui/components/not-found-status";
import { DocArticle, DocNav, DocNavBar } from "@zoonk/ui/components/site-docs";
import {
  FIRST_DOC,
  findDocSlug,
  getDocMap,
  getDocPath,
  readDocHead,
} from "@zoonk/ui/lib/site-docs";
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

async function getDoc(params: Props["params"]) {
  const { page } = await params;
  const slug = findDocSlug(DOC_SLUGS, page);

  if (!slug) {
    return null;
  }

  return { markdown: await readDoc(slug), slug };
}

/** The guide is in English in every language, so each page is one address in search. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = await getDoc(params);

  if (!doc) {
    const t = await getExtracted();
    return { robots: { follow: false, index: false }, title: t("Page not found") };
  }

  const { markdown, slug } = doc;
  const { lead, title } = readDocHead(markdown);

  return {
    alternates: {
      canonical: new URL(getDocPath(slug), BRANDS_URL).toString(),
      types: { "text/markdown": `/docs/${slug}.md` },
    },
    description: lead,
    title,
  };
}

export default async function DocPage({ params }: Props) {
  const [doc, index, locale] = await Promise.all([
    getDoc(params),
    readDoc(FIRST_DOC),
    getAppLocale(),
  ]);

  if (!doc) {
    return (
      <>
        <NotFoundPage />
        <NotFoundStatus />
      </>
    );
  }

  const { markdown, slug } = doc;
  const map = getDocMap(DOC_SLUGS, index);

  const paths = DOC_SLUGS.map((other) => {
    const href = getDocPath(other);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `href` is typed, and its language in front is plain text.
    return getPathname({ href, locale }) as Route;
  });

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current="docs" tone="paper" />
      <DocNavBar current={slug} link={GuideLink} map={map} />
      <div className="st-wrap st-docs-page flex-1">
        <DocNav current={slug} link={GuideLink} map={map} />
        <main>
          <DocArticle link={GuideLink} markdown={markdown} />
        </main>
      </div>
      <SiteFooter />
      <LoadDocs paths={paths} />
    </div>
  );
}
