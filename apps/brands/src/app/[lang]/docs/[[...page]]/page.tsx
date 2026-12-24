import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { readDoc } from "@/docs/docs";
import { GuideLink } from "@/docs/docs-link";
import { DOC_SLUGS } from "@/docs/slugs";
import { getAppLocale } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { LoadDocs } from "@zoonk/ui/components/load-docs";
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
import { notFound } from "next/navigation";
import "./docs.css";

type Props = PageProps<"/[lang]/docs/[[...page]]">;

export const dynamicParams = false;

export function generateStaticParams() {
  return DOC_SLUGS.map((slug) => ({ page: slug === FIRST_DOC ? [] : [slug] }));
}

async function getDoc(params: Props["params"]) {
  const { page } = await params;
  const slug = findDocSlug(DOC_SLUGS, page);

  if (!slug) {
    notFound();
  }

  return { markdown: await readDoc(slug), slug };
}

/** The guide is in English in every language, so each page is one address in search. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { markdown, slug } = await getDoc(params);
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
  const [{ markdown, slug }, index, locale] = await Promise.all([
    getDoc(params),
    readDoc(FIRST_DOC),
    getAppLocale(),
  ]);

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
