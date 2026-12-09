import "server-only";
import {
  getFeatureNames,
  getMarketingHeroes,
  getMarketingIndexTitles,
  getSolutionNames,
} from "@/components/marketing/marketing-names";
import { getPlanSummaries, getPricingName } from "@/components/pricing/pricing-words";
import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { getCatalogTitle, getCategoryTitles } from "@/lib/categories/category";
import {
  FEATURE_GROUPS,
  MARKETING_PATHS,
  type MarketingSlug,
  SOLUTION_SLUGS,
  isFeatureSlug,
  isSolutionSlug,
} from "@/lib/public/marketing-pages";
import { COURSE_CATEGORIES, type CourseCategory, isValidCategory } from "@zoonk/utils/categories";
import { getExtracted } from "next-intl/server";
import { ArtTile, CoverImage, createShareCardImage } from "./catalog-opengraph-image";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import { getOpenGraphText } from "./open-graph-word-break";
import { PAPER_COLORS, WORRY_TINT } from "./paper-palette";
import { ShareCardIcon } from "./share-card-icon";
import { getRenderableImageSrc } from "./share-card-image-src";
import { MarkList, getFeatureMark, getMark, getSolutionMark } from "./share-card-marks";

/** Every public page with a card of its own, by its path: the card is served at `/share-card` + it. */
export const PAGE_SHARE_CARD_PATHS: readonly string[] = [
  ...MARKETING_PATHS,
  "/pricing",
  "/courses",
  ...COURSE_CATEGORIES.map((category) => `/courses/${category}`),
];

const WORRY_WEIGHT = 500;
const PLAN_INSET = 44;
const SUMMARY_SIZE = 24;

/** Two of each group's features, in the order a learner meets them, as the features page lists them. */
const LISTED_FEATURES = FEATURE_GROUPS.flatMap((group) => group.slugs.slice(0, 2));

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

/** The courses card shows the first subjects' pictures, as the catalog's first row does. */
const CATALOG_PREVIEW = ["science", "languages", "math", "history"] as const;

/** A visitor's worry, drawn as their message, as the page's first screen draws it. */
function Worry({ language, text }: { language: string; text: string }) {
  return (
    <span
      style={{
        background: WORRY_TINT,
        borderRadius: "24px 24px 24px 6px",
        display: "flex",
        flexWrap: "wrap",
        fontSize: 34,
        fontWeight: getOpenGraphTitleWeight(text, WORRY_WEIGHT),
        letterSpacing: "-0.01em",
        lineHeight: 1.3,
        padding: "12px 22px 14px",
        textWrap: "balance",
      }}
    >
      {getOpenGraphText({ language, text })}
    </span>
  );
}

async function createMarketingCard({ locale, slug }: { locale: string; slug: MarketingSlug }) {
  const [t, heroes] = await Promise.all([
    getExtracted({ locale, namespace: "marketing" }),
    getMarketingHeroes(locale),
  ]);

  const { pain, promise } = heroes[slug];
  const mark = getMark(slug);

  const worry = t({
    description:
      "Wraps a sentence a visitor might say in your language's quotation marks, such as “…” or « … ».",
    message: "“{quote}”",
    values: { quote: pain },
  });

  return createShareCardImage({
    art: (
      <ArtTile background={mark.tint}>
        <ShareCardIcon color={mark.text} icon={mark.icon} size={196} strokeWidth={1.5} />
      </ArtTile>
    ),
    language: locale,
    lead: <Worry language={locale} text={worry} />,
    title: promise,
  });
}

async function createSolutionsCard(locale: string) {
  const [{ solutions }, names] = await Promise.all([
    getMarketingIndexTitles(locale),
    getSolutionNames(locale),
  ]);

  const items = SOLUTION_SLUGS.map((slug) => ({
    mark: getSolutionMark(slug),
    name: names[slug].name,
    slug,
  }));

  return createShareCardImage({
    art: <MarkList items={items} language={locale} />,
    language: locale,
    title: solutions,
  });
}

async function createFeaturesCard(locale: string) {
  const [{ features }, names] = await Promise.all([
    getMarketingIndexTitles(locale),
    getFeatureNames(locale),
  ]);

  const items = LISTED_FEATURES.map((slug) => ({
    mark: getFeatureMark(slug),
    name: names[slug].name,
    slug,
  }));

  return createShareCardImage({
    art: <MarkList items={items} language={locale} />,
    language: locale,
    title: features,
  });
}

/** A summary breaks only between its parts, never inside "20 lessons". */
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
  const [title, plans] = await Promise.all([getPricingName(locale), getPlanSummaries(locale)]);

  return createShareCardImage({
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
  });
}

async function createCatalogCard(locale: string) {
  const title = await getCatalogTitle(locale);
  const images = CATALOG_PREVIEW.map((category) => SUBJECT_IMAGES.get(category) ?? "");

  return createShareCardImage({
    art: (
      <ArtTile>
        <div style={{ display: "flex", flexWrap: "wrap", height: "100%", width: "100%" }}>
          {images.map((src) => (
            <div key={src} style={{ display: "flex", height: "50%", width: "50%" }}>
              <CoverImage src={src} />
            </div>
          ))}
        </div>
      </ArtTile>
    ),
    language: locale,
    title,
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

  return createShareCardImage({
    art: (
      <ArtTile>
        <CoverImage src={SUBJECT_IMAGES.get(category) ?? ""} />
      </ArtTile>
    ),
    language: locale,
    title: titles[category] ?? "",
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

  if (section === "courses") {
    if (!slug) {
      return createCatalogCard(locale);
    }

    return isValidCategory(slug) ? createCategoryCard({ category: slug, locale }) : null;
  }

  return null;
}
