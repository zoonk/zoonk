import { getSubjectTone } from "@/components/catalog-site/course-tone";
import "server-only";
import { getMarketingHeroes } from "@/components/marketing/marketing-heroes";
import { getFeatureNames, getSolutionNames } from "@/components/marketing/marketing-names";
import { getPricingHeadline } from "@/components/pricing/pricing-headline";
import { getPlanSummaries } from "@/components/pricing/pricing-words";
import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { getCategoryTitles } from "@/lib/categories/category";
import {
  MARKETING_PATHS,
  type MarketingSlug,
  isFeatureSlug,
  isSolutionSlug,
} from "@/lib/public/marketing-pages";
import { FEATURE_LOOKS, SOLUTION_LOOKS } from "@/lib/public/tones";
import { COURSE_CATEGORIES, type CourseCategory, isValidCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";
import { ArtTile, CoverTile, createShareCardImage } from "./catalog-opengraph-image";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import { PAPER_COLORS } from "./paper-palette";
import { ShareCardFigure, ShareCardGroup } from "./share-card-art";
import { OWN_PICTURES_RENDERER } from "./share-card-image";
import { getRenderableImageSrc } from "./share-card-image-src";
import { keepEm, splitMarkedTitle, splitPromise } from "./share-card-title";

/** Every public page with a card of its own, by its path: the card is served at `/share-card` + it. */
export const PAGE_SHARE_CARD_PATHS: readonly string[] = [
  ...MARKETING_PATHS,
  "/pricing",
  "/download",
  "/brands",
  "/courses",
  ...COURSE_CATEGORIES.map((category) => `/courses/${category}`),
];

const PLAN_INSET = 44;
const SUMMARY_SIZE = 24;

/**
 * Each subject's picture, read and converted while the module loads, as `shareCardFonts` are: Next
 * doesn't wait for a file read when it prerenders a card, and leaves one still waiting on it to
 * render on every request.
 */
const SUBJECT_IMAGES = new Map(
  await Promise.all(
    COURSE_CATEGORIES.map(
      async (category) =>
        [
          category,
          await getRenderableImageSrc({
            fallbackImagePath: getDefaultChapterImage({ categories: [{ category }] }),
          }),
        ] as const,
    ),
  ),
);

/** A page's picture stands at the foot of the card, a character on its own feet and an object tilted. */
const FIGURE = { bottom: 24, right: 14, size: 500 };
const PROP_TILT = 6;

function createPageCard(card: Omit<Parameters<typeof createShareCardImage>[0], "renderer">) {
  return createShareCardImage({ ...card, renderer: OWN_PICTURES_RENDERER });
}

async function createMarketingCard({ locale, slug }: { locale: string; slug: MarketingSlug }) {
  const [heroes, features, solutions] = await Promise.all([
    getMarketingHeroes(locale),
    getFeatureNames(locale),
    getSolutionNames(locale),
  ]);

  const { art, tone } = isSolutionSlug(slug) ? SOLUTION_LOOKS[slug] : FEATURE_LOOKS[slug];
  const { name } = isSolutionSlug(slug) ? solutions[slug] : features[slug];

  return createPageCard({
    art: <ShareCardFigure art={art} tilt={"prop" in art ? PROP_TILT : 0} {...FIGURE} />,
    language: locale,
    title: splitPromise({ language: locale, name, promise: heroes[slug].promise }),
    tone,
  });
}

async function createSolutionsCard(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return createPageCard({
    art: <ShareCardGroup name="solutions" />,
    language: locale,
    title: splitMarkedTitle(
      t.markup({
        description:
          "The Solutions page's headline: any goal begins with one sentence the visitor types. <em> marks the highlighted phrase.",
        message: "Every goal starts with <em>one sentence.</em>",
        values: { em: keepEm },
      }),
    ),
    tone: "blue",
  });
}

async function createFeaturesCard(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return createPageCard({
    art: <ShareCardGroup name="features" />,
    language: locale,
    title: splitMarkedTitle(
      t.markup({
        description:
          "The Features page's headline: finish what you start. <em> marks the part on its own line.",
        message: "Everything it takes to <em>finish what you start.</em>",
        values: { em: keepEm },
      }),
    ),
    tone: "sky",
  });
}

/**
 * Each part of a summary on a line of its own, so it never breaks inside "20 lessons", and each
 * starts as a line does ("Every goal" / "Every lesson"), not as the middle of a sentence.
 */
function getSummaryLines({ locale, summary }: { locale: string; summary: string }): string[] {
  return summary
    .split(/\s*[·・]\s*/u)
    .map((part) => `${part.charAt(0).toLocaleUpperCase(locale)}${part.slice(1)}`);
}

function PlanRow({ locale, name, summary }: { locale: string; name: string; summary: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <span
        style={{
          fontSize: 48,
          fontWeight: getOpenGraphTitleWeight(name),
          letterSpacing: "-0.03em",
          lineHeight: 1,
        }}
      >
        {name}
      </span>
      <div
        style={{
          color: PAPER_COLORS.muted,
          display: "flex",
          flexDirection: "column",
          fontSize: SUMMARY_SIZE,
          lineHeight: 1.3,
        }}
      >
        {getSummaryLines({ locale, summary }).map((line) => (
          <span key={line}>{line}</span>
        ))}
      </div>
    </div>
  );
}

async function createPricingCard(locale: string) {
  const [title, plans] = await Promise.all([getPricingHeadline(locale), getPlanSummaries(locale)]);

  return createPageCard({
    art: (
      <ArtTile>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 32,
            padding: `0 ${PLAN_INSET}px`,
            width: "100%",
          }}
        >
          <PlanRow locale={locale} {...plans.free} />
          <div style={{ background: PAPER_COLORS.edge, display: "flex", height: 1.5 }} />
          <PlanRow locale={locale} {...plans.plus} />
        </div>
      </ArtTile>
    ),
    language: locale,
    title,
    tone: "blue",
  });
}

async function createCatalogCard(locale: string) {
  const t = await getExtracted({ locale });

  return createPageCard({
    art: <ShareCardGroup name="courses" />,
    language: locale,
    title: splitMarkedTitle(
      t.markup({
        description:
          "Explore courses' headline: there is a course for whatever the visitor wants to learn. <em> marks the part on its own line.",
        message: "A course for anything <em>you want to learn.</em>",
        values: { em: keepEm },
      }),
    ),
    tone: "peach",
  });
}

async function createBrandsCard(locale: string) {
  const t = await getExtracted({ locale });

  return createPageCard({
    art: <ShareCardGroup name="brands" />,
    language: locale,
    title: splitMarkedTitle(
      t.markup({
        description:
          "The headline of the page that lists brands: learn to use a thing from the company that makes it. <em> marks the part on its own line.",
        message: "Learn it from <em>who makes it.</em>",
        values: { em: keepEm },
      }),
    ),
    tone: "peach",
  });
}

async function createDownloadCard(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return createPageCard({
    art: <ShareCardFigure art={{ cast: "zu-cheer" }} tilt={0} {...FIGURE} />,
    language: locale,
    title: splitMarkedTitle(
      t.markup({
        description:
          "The download page's headline, over the App Store and Google Play buttons: Zoonk has an app for the visitor's phone. <em> marks the part on its own line.",
        message: "Zoonk on <em>your phone.</em>",
        values: { em: keepEm },
      }),
    ),
    tone: "sky",
  });
}

async function createCategoryCard({
  category,
  locale,
}: {
  category: CourseCategory;
  locale: string;
}) {
  const titles = await getCategoryTitles(locale);

  return createPageCard({
    art: <CoverTile src={SUBJECT_IMAGES.get(category) ?? ""} />,
    language: locale,
    title: { lead: titles[category] ?? "" },
    tone: getSubjectTone(category),
  });
}

/** The card for a public page's path, or null when the page has none of its own. */
export async function createPageOpenGraphImage({
  locale,
  path,
}: {
  locale: string;
  path: string;
}): Promise<Response | null> {
  const [section, slug, ...rest] = path.split("/").filter(Boolean);

  if (rest.length > 0) {
    return null;
  }

  if (section === "solutions") {
    if (!slug) {
      return createSolutionsCard(locale);
    }

    return isSolutionSlug(slug) ? createMarketingCard({ locale, slug }) : null;
  }

  if (section === "features") {
    if (!slug) {
      return createFeaturesCard(locale);
    }

    return isFeatureSlug(slug) ? createMarketingCard({ locale, slug }) : null;
  }

  if (section === "pricing" && !slug) {
    return createPricingCard(locale);
  }

  if (section === "download" && !slug) {
    return createDownloadCard(locale);
  }

  if (section === "brands" && !slug) {
    return createBrandsCard(locale);
  }

  if (section === "courses") {
    if (!slug) {
      return createCatalogCard(locale);
    }

    return isValidCategory(slug) ? createCategoryCard({ category: slug, locale }) : null;
  }

  return null;
}
