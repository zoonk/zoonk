import { NotFoundPage } from "@/components/not-found-page";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DocArticle } from "@/docs/doc-article";
import { getDocMap } from "@/docs/doc-map";
import { DocNav, DocNavBar } from "@/docs/doc-nav";
import { findDocSlug, readDoc } from "@/docs/docs";
import { LoadGuide } from "@/docs/load-guide";
import { DOC_SLUGS, getDocPath } from "@/docs/slugs";
import { NotFoundStatus } from "@zoonk/ui/components/not-found-status";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/docs/[[...page]]">;

export const ensureStatic = "navigation";

/** All one static answer, so it reads its address outside any boundary, which would put a skeleton in the HTML. */
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return DOC_SLUGS.map((slug) => ({ page: slug === "index" ? [] : [slug] }));
}

async function getDoc(params: Props["params"]) {
  const { page } = await params;
  const slug = findDocSlug(page);

  if (!slug) {
    return null;
  }

  const markdown = await readDoc(slug);
  const [, title = ""] = /^# (?<title>.+)$/mu.exec(markdown) ?? [];
  const [, lead = ""] = /^# .+\n+(?<lead>[^#\n].*)$/mu.exec(markdown) ?? [];
  return { lead, markdown, slug, title };
}

/** The guide is in English in every language, so each page is one address in search. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = await getDoc(params);

  if (!doc) {
    const t = await getExtracted();
    return { robots: { follow: false, index: false }, title: t("Page not found") };
  }

  const { lead, slug, title } = doc;
  const path = getDocPath(slug);

  return {
    alternates: {
      canonical: new URL(path, BRANDS_URL).toString(),
      types: { "text/markdown": `/docs/${slug}.md` },
    },
    description: lead.replaceAll(/[*`]|\[|\]\([^)]*\)/gu, ""),
    title,
  };
}

export default async function DocPage({ params }: Props) {
  const [doc, index] = await Promise.all([getDoc(params), readDoc("index")]);

  if (!doc) {
    return (
      <>
        <NotFoundPage />
        <NotFoundStatus />
      </>
    );
  }

  const { markdown, slug } = doc;
  const map = getDocMap(index);

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current="/docs" tone="paper" />
      <DocNavBar current={slug} map={map} />
      <div className="st-wrap brands-doc-page flex-1">
        <DocNav current={slug} map={map} />
        <main>
          <DocArticle markdown={markdown} />
        </main>
      </div>
      <SiteFooter />
      <LoadGuide />
    </div>
  );
}
