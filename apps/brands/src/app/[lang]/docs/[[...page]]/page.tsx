import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DocArticle } from "@/docs/doc-article";
import { findDocSlug, readDoc } from "@/docs/docs";
import { DOC_SLUGS, getDocPath } from "@/docs/slugs";
import { BRANDS_URL } from "@zoonk/utils/url";
import { ChevronLeftIcon } from "lucide-react";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/docs/[[...page]]">;

/** In English like the guide itself. */
const GUIDE_NAME = "Docs";

export const dynamicParams = false;

export function generateStaticParams() {
  return DOC_SLUGS.map((slug) => ({ page: slug === "index" ? [] : [slug] }));
}

async function getDoc(params: Props["params"]) {
  const { page } = await params;
  const slug = findDocSlug(page);

  if (!slug) {
    notFound();
  }

  const markdown = await readDoc(slug);
  const [, title = ""] = /^# (?<title>.+)$/mu.exec(markdown) ?? [];
  const [, lead = ""] = /^# .+\n+(?<lead>[^#\n].*)$/mu.exec(markdown) ?? [];
  return { lead, markdown, slug, title };
}

/** The guide is in English in every language, so each page is one address in search. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lead, slug, title } = await getDoc(params);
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
  const { markdown, slug } = await getDoc(params);

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader tone="paper" />
      <main className="st-wrap brands-doc-page flex-1">
        {slug !== "index" && (
          <a className="brands-doc-back" href={getDocPath("index")} lang="en">
            <ChevronLeftIcon aria-hidden="true" />
            {GUIDE_NAME}
          </a>
        )}
        <DocArticle markdown={markdown} />
      </main>
      <SiteFooter />
    </div>
  );
}
