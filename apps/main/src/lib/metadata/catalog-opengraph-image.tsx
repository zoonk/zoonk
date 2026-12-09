import "server-only";
import { countEms } from "@/lib/certificates/certificate-layout";
import { ImageResponse } from "next/og";
import { type ReactNode } from "react";
import { truncateCatalogImageText } from "./catalog-opengraph-description";
import { OpenGraphBrand } from "./open-graph-brand";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import {
  getOpenGraphPieces,
  getOpenGraphText,
  getOpenGraphWordBreak,
} from "./open-graph-word-break";
import { PAPER_COLORS } from "./paper-palette";
import { shareCardFonts } from "./share-card-fonts";
import { SHARE_CARD_SIZE } from "./share-card-image";
import { getRenderableImageSrc } from "./share-card-image-src";

const MAX_TITLE_LENGTH = 76;
export const ART_SIZE = 420;
const CARD_INSET = 64;
const ART_GAP = 56;

const ART_BOTTOM_ON_TEXT_BASELINE = 64;
const TITLE_WIDTH = SHARE_CARD_SIZE.width - CARD_INSET * 2 - ART_GAP - ART_SIZE;

/**
 * Each size the title steps down through, with the lines it may take there: one short word stands
 * large, and the smallest size holds whatever is left, unless one word is too long for its line.
 */
const TITLE_STEPS = [
  { lines: 1, size: 104 },
  { lines: 2, size: 84 },
  { lines: 2, size: 72 },
] as const;

const SMALLEST_TITLE_SIZE = 62;
const MAX_LINES = 5;
const MAX_LINES_UNDER_LEAD = 4;

/** Geist's average advance at the title's weight and tracking. */
const NARROW_EM = 0.55;

/** Balanced lines on several rows don't fill each one, so they hold this much of their width. */
const WRAPPED_FILL = 0.85;

export type CatalogSubjectChip = { label: string; text: string; tint: string };

/** What a card says on its left: an optional line above the title, the title, and facts under it. */
type ShareCardText = { facts?: string | null; language: string; lead?: ReactNode; title: string };

type CatalogOpenGraphImageParams = {
  facts: string | null;
  fallbackImagePath: string;
  imageUrl?: string | null;
  language: string;
  subject: CatalogSubjectChip | null;
  title: string;
};

/**
 * A card in the catalog's shape: the words on the left and a square of art on the right. The title
 * is drawn whole, so a caller whose title has no bound, such as a course's, cuts it first.
 */
export function createShareCardImage({ art, ...text }: ShareCardText & { art: ReactNode }) {
  return new ImageResponse(<ShareCardLayout art={art} {...text} />, {
    ...SHARE_CARD_SIZE,
    fonts: shareCardFonts,
  });
}

/** A course's title is a learner's or a writer's and can run long, so it's cut to fit. */
export async function createCatalogOpenGraphImage({
  fallbackImagePath,
  imageUrl,
  subject,
  ...text
}: CatalogOpenGraphImageParams) {
  const imageSrc = await getRenderableImageSrc({ fallbackImagePath, imageUrl });

  return createShareCardImage({
    ...text,
    art: (
      <ArtTile>
        <CoverImage src={imageSrc} />
      </ArtTile>
    ),
    lead: subject && <SubjectChip subject={subject} />,
    title: truncateCatalogImageText({
      language: text.language,
      maxLength: getMaxTitleLength(text.title),
      text: text.title,
    }),
  });
}

/**
 * A `"use cache"` entry can't hold a `Response`, so a cached card keeps its bytes and headers and
 * answers with a new one each time.
 */
export async function readShareCard(image: Response) {
  const headers: [string, string][] = [];
  image.headers.forEach((value, key) => headers.push([key, value]));

  return { headers, png: new Uint8Array(await image.arrayBuffer()) };
}

export function answerShareCard({ headers, png }: Awaited<ReturnType<typeof readShareCard>>) {
  return new Response(png, { headers });
}

function getEmWidth(text: string): number {
  return countEms({ narrow: NARROW_EM, text });
}

/** A wide script fills the title's lines with fewer characters, so it's cut sooner. */
function getMaxTitleLength(title: string): number {
  const ems = getEmWidth(title);

  return ems > 0
    ? Math.floor((MAX_TITLE_LENGTH * NARROW_EM * title.length) / ems)
    : MAX_TITLE_LENGTH;
}

function getLongestWordEms({ language, title }: { language: string; title: string }): number {
  const pieces = getOpenGraphPieces({ language, text: title });
  return Math.max(0, ...pieces.map((piece) => getEmWidth(piece)));
}

/**
 * The smallest size holds as many lines as fit under the brand: fewer when a line such as a chip or
 * a visitor's worry sits above the title.
 */
function getTitleFontSize({
  hasLead,
  language,
  title,
}: {
  hasLead: boolean;
  language: string;
  title: string;
}): number {
  const longestWord = getLongestWordEms({ language, title });
  const whole = getEmWidth(title);
  const maxLines = hasLead ? MAX_LINES_UNDER_LEAD : MAX_LINES;

  const step = TITLE_STEPS.find(({ lines, size }) => {
    const lineEms = TITLE_WIDTH / size;
    const room = lines === 1 ? lineEms : lineEms * lines * WRAPPED_FILL;

    return longestWord <= lineEms && whole <= room;
  });

  return (
    step?.size ??
    Math.min(
      SMALLEST_TITLE_SIZE,
      Math.floor(TITLE_WIDTH / longestWord),
      Math.floor((TITLE_WIDTH * maxLines * WRAPPED_FILL) / whole),
    )
  );
}

function SubjectChip({ subject }: { subject: CatalogSubjectChip }) {
  return (
    <span
      style={{
        alignSelf: "flex-start",
        background: subject.tint,
        borderRadius: 10,
        color: subject.text,
        fontSize: 28,
        fontWeight: 500,
        letterSpacing: "-0.01em",
        padding: "6px 16px 8px",
      }}
    >
      {subject.label}
    </span>
  );
}

export function ArtTile({
  background = PAPER_COLORS.paper,
  children,
}: {
  background?: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        alignItems: "center",
        background,
        border: `1.5px solid ${PAPER_COLORS.edge}`,
        borderRadius: 44,
        boxShadow: `0 24px 56px -16px ${PAPER_COLORS.shadow}`,
        display: "flex",
        flexShrink: 0,
        height: ART_SIZE,
        justifyContent: "center",
        overflow: "hidden",
        width: ART_SIZE,
      }}
    >
      {children}
    </div>
  );
}

export function CoverImage({ src }: { src: string }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image.
    <img alt="" src={src} style={{ height: "100%", objectFit: "cover", width: "100%" }} />
  );
}

function ShareCardLayout({
  art,
  facts,
  language,
  lead,
  title,
}: ShareCardText & { art: ReactNode }) {
  return (
    <div
      style={{
        background: PAPER_COLORS.ground,
        color: PAPER_COLORS.ink,
        display: "flex",
        fontFamily: "Geist",
        height: "100%",
        width: "100%",
        wordBreak: getOpenGraphWordBreak(language),
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: `56px 0 56px ${CARD_INSET}px`,
          width: CARD_INSET + TITLE_WIDTH,
        }}
      >
        <OpenGraphBrand size={40} />

        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
          {lead && <div style={{ display: "flex", marginBottom: 22 }}>{lead}</div>}

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              fontSize: getTitleFontSize({ hasLead: Boolean(lead), language, title }),
              fontWeight: getOpenGraphTitleWeight(title),
              letterSpacing: "-0.04em",
              lineHeight: 1.02,
              textWrap: "balance",
            }}
          >
            {getOpenGraphText({ language, text: title })}
          </div>

          {facts && (
            <span
              style={{
                color: PAPER_COLORS.muted,
                fontFamily: "Geist Mono",
                fontSize: 26,
                marginTop: 30,
              }}
            >
              {facts}
            </span>
          )}
        </div>
      </div>

      <div
        style={{
          alignItems: "flex-end",
          display: "flex",
          flexShrink: 0,
          padding: `0 ${CARD_INSET}px ${ART_BOTTOM_ON_TEXT_BASELINE}px ${ART_GAP}px`,
        }}
      >
        {art}
      </div>
    </div>
  );
}
