import { HiringIdea, ProfileIdea } from "@/components/home-company-ideas";
import { HomeExamples } from "@/components/home-examples";
import {
  CourseIdea,
  HowToIdea,
  NumbersIdea,
  OwnSiteIdea,
  WhyIdea,
} from "@/components/home-lesson-ideas";
import { AIIdea, DocsIdea, FilmIdea, PicturesIdea } from "@/components/home-making-ideas";
import { HeroPieces } from "@/components/home-pieces";
import { Prices } from "@/components/prices";
import { HOW_ID, WEBSITE_ID } from "@/components/section-ids";
import { SitePage } from "@/components/site-page";
import { WebsiteBox } from "@/components/website-box";
import { getPageMetadata } from "@/lib/page-metadata";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { em } from "@zoonk/ui/components/poster-field";
import { SplitHero } from "@zoonk/ui/components/poster-hero";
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
        "Turn your pictures, help pages and docs into short lessons and courses that show what your product does and how to use it. People open them with no account. See your page before you pay.",
    }),
    href: "/",
    title: {
      absolute: t({
        description: "The companies' site's title in search results and the browser tab.",
        message: "Zoonk for Brands: short lessons that show your product working",
      }),
    },
  });
}

export default async function HomePage() {
  const t = await getExtracted();

  return (
    <SitePage tone="blue">
      <JsonLd items={[SITE_JSON_LD]} />
      <SplitHero
        clip
        lead={t({
          description:
            "Under “Show your product working.” The lessons are on the company's own page and made of its photos, screenshots and help pages.",
          message:
            "Short lessons made from your own pictures and help pages. People see why it’s worth it and how to use it.",
        })}
        scene={<HeroPieces />}
        title={t.rich({
          description:
            "The companies' site's headline: what a company gets to do, show its product doing its job. <em> marks the part on its own line.",
          message: "Show your product <em>working.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <WebsiteBox id={WEBSITE_ID} />
      </SplitHero>
      <div className="scroll-mt-10" id={HOW_ID}>
        <WhyIdea />
        <HowToIdea />
        <CourseIdea />
        <DocsIdea />
        <PicturesIdea />
        <AIIdea />
        <FilmIdea />
        <OwnSiteIdea />
        <NumbersIdea />
        <HiringIdea />
        <ProfileIdea />
      </div>
      <HomeExamples />
      <Prices />
    </SitePage>
  );
}
