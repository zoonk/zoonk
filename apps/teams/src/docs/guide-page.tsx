import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { DOCS_PATH } from "@/lib/site-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { readDoc } from "@zoonk/page-markdown/read-doc";
import { DocPage } from "@zoonk/ui/components/site-docs";
import { FIRST_DOC, getDocMetadata, getDocPath } from "@zoonk/ui/lib/site-docs";
import { TEAMS_URL } from "@zoonk/utils/url";
import { type Metadata, type Route } from "next";
import { GuideLink } from "./docs-link";
import { DOC_SLUGS, type DocSlug } from "./slugs";

export async function getGuideMetadata(slug: DocSlug): Promise<Metadata> {
  return getDocMetadata({ markdown: await readDoc(slug), site: TEAMS_URL, slug });
}

export async function GuidePage({ slug }: { slug: DocSlug }) {
  const [index, locale, markdown] = await Promise.all([
    readDoc(FIRST_DOC),
    getAppLocale(),
    readDoc(slug),
  ]);

  return (
    <DocPage
      current={slug}
      footer={<SiteFooter path={DOCS_PATH} />}
      header={<SiteHeader current={DOCS_PATH} tone="paper" />}
      index={index}
      link={GuideLink}
      markdown={markdown}
      paths={DOC_SLUGS.map((page) => {
        const href = getDocPath(page);
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `href` is typed, and its language in front is plain text.
        return getPathname({ href, locale }) as Route;
      })}
      slugs={DOC_SLUGS}
    />
  );
}
