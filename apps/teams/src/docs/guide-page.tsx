import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DOCS_PATH } from "@/lib/site-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { LoadDocs } from "@zoonk/ui/components/load-docs";
import { DocArticle, DocNav, DocNavBar } from "@zoonk/ui/components/site-docs";
import { FIRST_DOC, getDocMap, getDocPath, readDocHead } from "@zoonk/ui/lib/site-docs";
import { TEAMS_URL } from "@zoonk/utils/url";
import { type Metadata, type Route } from "next";
import { readDoc } from "./docs";
import { GuideLink } from "./docs-link";
import { DOC_SLUGS, type DocSlug } from "./slugs";

/** The guide is in English in every language, so each page is one address in search. */
export async function getGuideMetadata(slug: DocSlug): Promise<Metadata> {
  const { lead, title } = readDocHead(await readDoc(slug));

  return {
    alternates: {
      canonical: new URL(getDocPath(slug), TEAMS_URL).toString(),
      types: { "text/markdown": new URL(`/docs/${slug}.md`, TEAMS_URL).toString() },
    },
    description: lead,
    title,
  };
}

/** One page of the guides for a company's own AI. */
export async function GuidePage({ slug }: { slug: DocSlug }) {
  const [markdown, index, locale] = await Promise.all([
    readDoc(slug),
    readDoc(FIRST_DOC),
    getAppLocale(),
  ]);

  const map = getDocMap(DOC_SLUGS, index);

  const paths = DOC_SLUGS.map((page) => {
    const href = getDocPath(page);
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `href` is typed, and its language in front is plain text.
    return getPathname({ href, locale }) as Route;
  });

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current={DOCS_PATH} tone="paper" />
      <DocNavBar current={slug} link={GuideLink} map={map} />
      <div className="st-wrap st-docs-page flex-1">
        <DocNav current={slug} link={GuideLink} map={map} />
        <main>
          <DocArticle link={GuideLink} markdown={markdown} />
        </main>
      </div>
      <SiteFooter path={DOCS_PATH} />
      <LoadDocs paths={paths} />
    </div>
  );
}
