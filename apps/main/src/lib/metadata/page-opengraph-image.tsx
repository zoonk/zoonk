import "server-only";
import {
  getMarketingHeroes,
  getMarketingIndexTitles,
} from "@/components/marketing/marketing-names";
import { getPlanSummaries, getPricingName } from "@/components/pricing/pricing-words";
import { getDefaultChapterImage } from "@/lib/catalog/default-images";
import { getCatalogTitle, getCategoryTitles } from "@/lib/categories/category";
import { FEATURE_MARKS } from "@/lib/public/feature-marks";
import {
  FEATURE_GROUPS,
  type FeatureSlug,
  MARKETING_PATHS,
  type MarketingSlug,
  SOLUTION_SLUGS,
  type SolutionSlug,
  isFeatureSlug,
  isSolutionSlug,
} from "@/lib/public/marketing-pages";
import { SOLUTION_MARKS } from "@/lib/public/solution-marks";
import { getKindIcon } from "@zoonk/learn/_components/kind-tile";
import { COURSE_CATEGORIES, type CourseCategory, isValidCategory } from "@zoonk/utils/categories";
import { type LucideIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ArtTile, CoverImage, createShareCardImage } from "./catalog-opengraph-image";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import { getOpenGraphText } from "./open-graph-word-break";
import {
  KIND_COLORS,
  PAPER_COLORS,
  SUBJECT_COLORS,
  TONE_COLORS,
  WORRY_TINT,
} from "./paper-palette";
import { ShareCardIcon } from "./share-card-icon";
import { getRenderableImageSrc } from "./share-card-image-src";

/** Every public page with a card of its own, by its path: the card is served at `/share-card` + it. */
export const PAGE_SHARE_CARD_PATHS: readonly string[] = [
  ...MARKETING_PATHS,
  "/pricing",
  "/courses",
  ...COURSE_CATEGORIES.map((category) => `/courses/${category}`),
];

type Mark = { icon: LucideIcon; text: string; tint: string };
type GridMark = { mark: Mark; slug: MarketingSlug };

const WORRY_WEIGHT = 500;
const GRID_TILE = 104;
const GRID_TILE_RADIUS = 25;
const GRID_ICON = 52;
const GRID_GAP = 22;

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

function getSolutionMark(slug: SolutionSlug): Mark {
  const { icon, subject } = SOLUTION_MARKS[slug];
  return { icon, ...SUBJECT_COLORS[subject] };
}

function getFeatureMark(slug: FeatureSlug): Mark {
  const mark = FEATURE_MARKS[slug];

  if (typeof mark === "string") {
    return { icon: getKindIcon(mark), ...KIND_COLORS[mark] };
  }

  return { icon: mark.icon, ...TONE_COLORS[mark.tone] };
}

function getMark(slug: MarketingSlug): Mark {
  return isSolutionSlug(slug) ? getSolutionMark(slug) : getFeatureMark(slug);
}

function MarkTile({ mark }: { mark: Mark }) {
  return (
    <div
      style={{
        alignItems: "center",
        background: mark.tint,
        borderRadius: GRID_TILE_RADIUS,
        display: "flex",
        height: GRID_TILE,
        justifyContent: "center",
        width: GRID_TILE,
      }}
    >
      <ShareCardIcon color={mark.text} icon={mark.icon} size={GRID_ICON} strokeWidth={1.8} />
    </div>
  );
}

function MarkGrid({ rows }: { rows: GridMark[][] }) {
  return (
    <ArtTile>
      <div style={{ display: "flex", flexDirection: "column", gap: GRID_GAP }}>
        {rows.map((row) => (
          <div key={row[0]?.slug} style={{ display: "flex", gap: GRID_GAP }}>
            {row.map(({ mark, slug }) => (
              <MarkTile key={slug} mark={mark} />
            ))}
          </div>
        ))}
      </div>
    </ArtTile>
  );
}

/** A visitor's worry, drawn as their message, as the page's first screen draws it. */
function Worry({ language, text }: { language: string; text: string }) {
  return (
    <span
      style={{
        background: WORRY_TINT,
        borderRadius: "24px 24px 24px 6px",
        fontSize: 34,
        fontWeight: getOpenGraphTitleWeight(text, WORRY_WEIGHT),
        letterSpacing: "-0.01em",
        lineHeight: 1.3,
        padding: "12px 22px 14px",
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
  const { solutions } = await getMarketingIndexTitles(locale);
  const marks = SOLUTION_SLUGS.map((slug) => ({ mark: getSolutionMark(slug), slug }));

  return createShareCardImage({
    art: <MarkGrid rows={[marks.slice(0, 3), marks.slice(3)]} />,
    language: locale,
    title: solutions,
  });
}

/** One row per group, as the features page lists them, in the order a learner meets them. */
async function createFeaturesCard(locale: string) {
  const { features } = await getMarketingIndexTitles(locale);

  const rows = FEATURE_GROUPS.map((group) =>
    group.slugs.slice(0, 3).map((slug) => ({ mark: getFeatureMark(slug), slug })),
  );

  return createShareCardImage({ art: <MarkGrid rows={rows} />, language: locale, title: features });
}

function PlanRow({ name, summary }: { name: string; summary: string }) {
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
      <span
        style={{ color: PAPER_COLORS.muted, fontSize: 24, lineHeight: 1.3, textWrap: "balance" }}
      >
        {summary}
      </span>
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
            padding: "0 44px",
            width: "100%",
          }}
        >
          <PlanRow {...plans.free} />
          <div style={{ background: PAPER_COLORS.edge, display: "flex", height: 1.5 }} />
          <PlanRow {...plans.plus} />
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
