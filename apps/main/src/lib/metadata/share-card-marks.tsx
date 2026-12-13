import { countEms } from "@/lib/certificates/certificate-layout";
import { FEATURE_MARKS } from "@/lib/public/feature-marks";
import { FEATURE_HUES } from "@/lib/public/marketing-hues";
import {
  type FeatureSlug,
  type MarketingSlug,
  type SolutionSlug,
  isSolutionSlug,
} from "@/lib/public/marketing-pages";
import { SOLUTION_MARKS } from "@/lib/public/solution-marks";
import { getKindIcon } from "@zoonk/learn/_components/kind-tile";
import { type LucideIcon, MessageCircleQuestionIcon } from "lucide-react";
import { ART_SIZE, ArtTile } from "./catalog-opengraph-image";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import { getOpenGraphPieces, getOpenGraphText } from "./open-graph-word-break";
import { HUE_COLORS, SUBJECT_COLORS } from "./paper-palette";
import { ShareCardIcon } from "./share-card-icon";

export type Mark = { icon: LucideIcon; text: string; tint: string };
export type ListedPage = { mark: Mark; name: string; slug: MarketingSlug };
const LIST_WEIGHT = 500;
const LIST_SIZE = 30;
const LIST_TILE = 50;
const LIST_TILE_RADIUS = 13;
const LIST_ICON = 27;
const LIST_GAP = 10;
const LIST_INSET = 30;
const LIST_MARK_GAP = 18;
const NAME_WIDTH = ART_SIZE - LIST_INSET * 2 - LIST_TILE - LIST_MARK_GAP;

/** Geist's average advance at the names' weight. */
const NARROW_EM = 0.56;

/** The room the list has, under and above an inset as wide as the one at its sides. */
const LIST_HEIGHT = ART_SIZE - LIST_INSET * 2;
const LINE_HEIGHT = 1.15;
const SMALLEST_NAME_SIZE = 18;

function getNameEms({ language, name }: { language: string; name: string }) {
  const pieces = getOpenGraphPieces({ language, text: name });

  return {
    longest: Math.max(...pieces.map((piece) => countEms({ narrow: NARROW_EM, text: piece }))),
    whole: countEms({ narrow: NARROW_EM, text: name }),
  };
}

function fitsHeight({ names, size }: { names: { whole: number }[]; size: number }): boolean {
  const rows = names.map(({ whole }) => {
    const lines = Math.ceil((whole * size) / NAME_WIDTH);
    return Math.max(LIST_TILE, lines * size * LINE_HEIGHT);
  });

  return rows.reduce((sum, row) => sum + row, LIST_GAP * (rows.length - 1)) <= LIST_HEIGHT;
}

/**
 * One size for every name: small enough that the longest word, such as Prüfungsvorbereitung, fits
 * its line, and that names wrapping to two lines, as French ones do, still fit the tile.
 */
function getNameSize({ items, language }: { items: ListedPage[]; language: string }): number {
  const names = items.map(({ name }) => getNameEms({ language, name }));
  const longest = Math.max(1, ...names.map((name) => name.longest));
  let size = Math.min(LIST_SIZE, Math.floor(NAME_WIDTH / longest));

  while (size > SMALLEST_NAME_SIZE && !fitsHeight({ names, size })) {
    size -= 1;
  }

  return size;
}

export function getSolutionMark(slug: SolutionSlug): Mark {
  const { icon, subject } = SOLUTION_MARKS[slug];
  return { icon, ...SUBJECT_COLORS[subject] };
}

export function getFeatureMark(slug: FeatureSlug): Mark {
  const mark = FEATURE_MARKS[slug];
  const colors = HUE_COLORS[FEATURE_HUES[slug]];

  // A share card draws icons only, so the two faces take the icons their kinds have in the app.
  if (mark === "buddy") {
    return { icon: MessageCircleQuestionIcon, ...colors };
  }

  if (mark === "trickster") {
    return { icon: getKindIcon("challenge"), ...colors };
  }

  return { icon: mark, ...colors };
}

export function getMark(slug: MarketingSlug): Mark {
  return isSolutionSlug(slug) ? getSolutionMark(slug) : getFeatureMark(slug);
}

function MarkTile({ mark }: { mark: Mark }) {
  return (
    <div
      style={{
        alignItems: "center",
        background: mark.tint,
        borderRadius: LIST_TILE_RADIUS,
        display: "flex",
        flexShrink: 0,
        height: LIST_TILE,
        justifyContent: "center",
        width: LIST_TILE,
      }}
    >
      <ShareCardIcon color={mark.text} icon={mark.icon} size={LIST_ICON} strokeWidth={1.9} />
    </div>
  );
}

/** An index page's pages by name, each beside its mark, as its menu lists them. */
export function MarkList({ items, language }: { items: ListedPage[]; language: string }) {
  const nameSize = getNameSize({ items, language });

  return (
    <ArtTile>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: LIST_GAP,
          padding: `0 ${LIST_INSET}px`,
          width: "100%",
        }}
      >
        {items.map(({ mark, name, slug }) => (
          <div key={slug} style={{ alignItems: "center", display: "flex", gap: LIST_MARK_GAP }}>
            <MarkTile mark={mark} />
            <span
              style={{
                display: "flex",
                flexWrap: "wrap",
                fontSize: nameSize,
                fontWeight: getOpenGraphTitleWeight(name, LIST_WEIGHT),
                letterSpacing: "-0.015em",
                lineHeight: LINE_HEIGHT,
              }}
            >
              {getOpenGraphText({ language, text: name })}
            </span>
          </div>
        ))}
      </div>
    </ArtTile>
  );
}
