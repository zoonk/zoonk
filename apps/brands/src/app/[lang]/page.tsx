import { AIIdea } from "@/components/home-ai-idea";
import { HiringIdea, ProfileIdea } from "@/components/home-company-ideas";
import { HomeExamples } from "@/components/home-examples";
import { CoursesIdea, DocsIdea, PeopleIdea, ProblemIdea, StuckIdea } from "@/components/home-ideas";
import { HeroPieces } from "@/components/home-pieces";
import { Prices } from "@/components/prices";
import { HOW_ID, WEBSITE_ID } from "@/components/section-ids";
import { SitePage } from "@/components/site-page";
import { WebsiteBox } from "@/components/website-box";
import { getPageMetadata } from "@/lib/page-metadata";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { BRANDS_URL, SITE_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Zoonk for Brands",
  publisher: { "@type": "Organization", name: "Zoonk", url: `${SITE_URL}/` },
  url: `${BRANDS_URL}/`,
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The companies' site in search results: what it is and what a company gets.",
      message:
        "Type your company’s website and get an academy: courses on your customers’ problems and on how to use your products. See it before you pay.",
    }),
    href: "/",
    title: {
      absolute: t({
        description: "The companies' site's title in search results and the browser tab.",
        message: "Zoonk for Brands: turn your website into an academy",
      }),
    },
  });
}

export default async function HomePage() {
  const t = await getExtracted();

  return (
    <SitePage tone="blue">
      <JsonLd items={[SITE_JSON_LD]} />
      <CenterHero
        behind={<HeroPieces />}
        foot={260}
        height={900}
        title={t.rich({
          description:
            "The companies' site's headline: what a company does, then what it gets, a place where its customers learn. <em> marks the part on its own line.",
          message: "Type your website. <em>Get your academy.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <WebsiteBox id={WEBSITE_ID} />
      </CenterHero>
      <div className="scroll-mt-10" id={HOW_ID}>
        <CoursesIdea />
        <ProblemIdea />
        <DocsIdea />
        <AIIdea />
        <StuckIdea />
        <PeopleIdea />
        <HiringIdea />
        <ProfileIdea />
      </div>
      <HomeExamples />
      <Prices />
    </SitePage>
  );
}
