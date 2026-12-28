import { PublicPage } from "@/components/public/public-page";
import { PublicViewTracker } from "@/components/public/public-view-tracker";
import { SiteClosing } from "@/components/public/site-closing";
import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { FEATURE_SLUGS, getFeatureHref } from "@/lib/public/marketing-pages";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { LearnGroup, PlanGroup, PracticeGroup } from "./features-wall";
import { HeroGoal } from "./hero-goal";
import { getFeatureNames, getMarketingIndexTitles } from "./marketing-names";
import { Cast } from "./poster-art";
import { ToolsGroup } from "./tools-wall";
import "@/components/public/public-features.css";
import "@/components/public/public-site.css";

export async function getFeaturesIndexMetadata(): Promise<Metadata> {
  const language = await lang();

  const [t, titles] = await Promise.all([
    getExtracted("marketing"),
    getMarketingIndexTitles(language),
  ]);

  return {
    alternates: getLocalizedAlternates({ href: "/features", language }),
    description: t(
      "Study plans, short lessons, mistake review, spaced review, mock exams, conversation practice and more. See everything built into a Zoonk plan.",
    ),
    openGraph: getPageShareCardImage({ alt: titles.features, href: "/features", locale: language }),
    title: { absolute: t("Features: everything your study plan does for you | Zoonk") },
  };
}

/** Features: a wall of posters by what they do for a learner, then the tools to use right away. */
export async function FeaturesIndexPage() {
  const locale = await getAppLocale();

  const [t, names, goals] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getExampleGoals(),
  ]);

  const jsonLd = itemListJsonLd({
    items: FEATURE_SLUGS.map((slug) => ({
      name: names[slug].name,
      url: getLocalizedUrl({ href: getFeatureHref(slug), language: locale }),
    })),
    name: t("Features"),
    url: getLocalizedUrl({ href: "/features", language: locale }),
  });

  return (
    <PublicPage
      closing={<SiteClosing example={goals["career-change"]} mood="cheer" tone="blue" />}
      ownStart
      pathname="/features"
      tone="sky"
    >
      <JsonLd items={[jsonLd]} />
      <PublicViewTracker contentId="all" page="feature" />

      <CenterHero
        clip
        scene={
          <Scene height={190} phone={150} width={1440}>
            <Cast eager at={[440, 30, 140, -5]} name="noodle-happy" phone={[22, 24, 100, -5]} />
            <Cast eager at={[580, 6, 160, 3]} layer={3} name="zu-cheer" phone={[108, 8, 115, 3]} />
            <Cast eager at={[740, 30, 140, -3]} name="beep-happy" phone={[206, 24, 100, -3]} />
            <Cast eager at={[890, 38, 140, 6]} name="otto-cheer" phone={[288, 28, 100, 6]} />
          </Scene>
        }
        size="hero"
        title={t.rich({
          description:
            "The Features page's headline: finish what you start. <em> marks the part on its own line.",
          message: "Everything it takes to <em>finish what you start.</em>",
          values: { em },
        })}
        tone="sky"
      >
        <HeroGoal example={goals["exam-prep"]} />
      </CenterHero>

      <Field tone="paper">
        <PlanGroup />
        <LearnGroup />
        <PracticeGroup />
        <ToolsGroup />
        <div className="st-wall-foot" />
      </Field>
    </PublicPage>
  );
}
