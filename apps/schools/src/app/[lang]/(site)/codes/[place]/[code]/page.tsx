import { CodeView } from "@/components/codes/code-view";
import { NotFoundPage } from "@/components/site/not-found-page";
import { SitePage } from "@/components/site/site-page";
import { getCodePath, getCodeUrl } from "@/lib/alternates";
import {
  type PublicCode,
  type PublicCodePage,
  findPublicCode,
  getPublicCodePage,
  listPublicCodes,
} from "@zoonk/core/schools/library/public-codes";
import {
  NotFoundPage as NotFoundAnswer,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { permanentRedirect } from "@zoonk/learner-web/i18n/navigation";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/codes/[place]/[code]">;

export const ensureStatic = "navigation";

/** All of it is one static answer, so it reads its address outside any boundary, as our course pages do. */
export const instant = { unstable_disableValidation: true };

/** A route needs one address to be built, and a new database has no codes. */
const NO_CODE = { code: "none", place: "none" };

/** A few are built with a release. The rest are on their first visit, and kept until what's written changes. */
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  const codes = await listPublicCodes();
  const first = codes.find(({ language }) => language === params.lang);
  return [first ? { code: first.code, place: first.where } : NO_CODE];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code, place } = await params;
  const [t, found] = await Promise.all([getExtracted(), findPublicCode({ code, where: place })]);
  const page = found && (await getPublicCodePage(found));

  if (!page) {
    return getNotFoundMetadata();
  }

  const { item } = page;
  const name = item.code ?? item.title;

  return {
    alternates: { canonical: getCodeUrl(found) },
    description: item.text ?? item.title,
    title: t({
      description:
        "The title, in search results, of the page of one curriculum code. {code} is the code, such as EF06MA07.",
      message: "{code}: lesson plan, activity and worksheet",
      values: { code: name },
    }),
  };
}

/** How a search engine or an AI agent knows which official skill it teaches. */
function toJsonLd({ found, page: { item, plan } }: { found: PublicCode; page: PublicCodePage }) {
  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    educationalAlignment: {
      "@type": "AlignmentObject",
      alignmentType: "teaches",
      educationalFramework: item.framework,
      targetName: item.code ?? item.title,
      ...(item.text && { targetDescription: item.text }),
      ...(item.link && { targetUrl: item.link }),
    },
    inLanguage: plan.language,
    learningResourceType: ["lesson plan", "activity", "worksheet"],
    name: item.title,
    timeRequired: `PT${plan.content.minutes}M`,
    url: getCodeUrl(found),
  };
}

export default async function CodePage({ params }: Props) {
  const { code, lang, place } = await params;
  const found = await findPublicCode({ code, where: place });
  const page = found && (await getPublicCodePage(found));

  if (!page) {
    return (
      <NotFoundAnswer>
        <NotFoundPage />
      </NotFoundAnswer>
    );
  }

  // It's written in its curriculum's language, wherever the reader came from.
  if (found.language !== lang) {
    return permanentRedirect({ href: getCodePath(found), locale: found.language });
  }

  return (
    <SitePage isInOneLanguage tone="sky">
      <JsonLd items={[toJsonLd({ found, page })]} />
      <CodeView page={page} place={found.place} />
    </SitePage>
  );
}
