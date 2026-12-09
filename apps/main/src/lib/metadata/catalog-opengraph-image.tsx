import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { countEms } from "@/lib/certificates/certificate-layout";
import { optimizeImage } from "@zoonk/core/images/optimize-image";
import { safeAsync } from "@zoonk/utils/error";
import { ImageResponse } from "next/og";
import { type ReactNode } from "react";
import { truncateCatalogImageText } from "./catalog-opengraph-description";
import { OpenGraphBrand } from "./open-graph-brand";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import { getOpenGraphText, getOpenGraphWordBreak } from "./open-graph-word-break";
import { PAPER_COLORS } from "./paper-palette";
import { shareCardFonts } from "./share-card-fonts";
import { SHARE_CARD_SIZE } from "./share-card-image";

const ROOT_OPEN_GRAPH_IMAGE_PATH = "src/app/icon.svg";
const MAX_TITLE_LENGTH = 76;
const ART_SIZE = 420;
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

type CatalogImageSource =
  | { kind: "public"; path: string }
  | { kind: "remote"; url: string }
  | { kind: "root" };

/** A card in the catalog's shape: the words on the left and a square of art on the right. */
export function createShareCardImage({ art, ...text }: ShareCardText & { art: ReactNode }) {
  return new ImageResponse(<ShareCardLayout art={art} {...text} />, {
    ...SHARE_CARD_SIZE,
    fonts: shareCardFonts,
  });
}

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
  const words = new Intl.Segmenter(language, { granularity: "word" }).segment(title);
  return Math.max(0, ...Array.from(words, ({ segment }) => getEmWidth(segment)));
}

function getTitleFontSize({ language, title }: { language: string; title: string }): number {
  const longestWord = getLongestWordEms({ language, title });
  const whole = getEmWidth(title);

  const step = TITLE_STEPS.find(({ lines, size }) => {
    const lineEms = TITLE_WIDTH / size;
    const room = lines === 1 ? lineEms : lineEms * lines * WRAPPED_FILL;

    return longestWord <= lineEms && whole <= room;
  });

  return step?.size ?? Math.min(SMALLEST_TITLE_SIZE, Math.floor(TITLE_WIDTH / longestWord));
}

function isImageSource(source: CatalogImageSource | null): source is CatalogImageSource {
  return Boolean(source);
}

/** Typed sources avoid dynamic filesystem joins, which make the build trace too much. */
function getImageSource(source: string | null | undefined): CatalogImageSource | null {
  if (!source) {
    return null;
  }

  if (source.startsWith("https://") || source.startsWith("http://")) {
    return { kind: "remote", url: source };
  }

  if (source.startsWith("/")) {
    return { kind: "public", path: source.slice(1) };
  }

  return null;
}

export async function getRenderableImageSrc({
  fallbackImagePath,
  imageUrl,
}: {
  fallbackImagePath: string;
  imageUrl?: string | null;
}): Promise<string> {
  const sources = [
    getImageSource(imageUrl),
    getImageSource(fallbackImagePath),
    { kind: "root" } as const,
  ].filter((source) => isImageSource(source));

  return getFirstRenderableImageSrc(sources);
}

async function getFirstRenderableImageSrc(sources: CatalogImageSource[]): Promise<string> {
  const [source, ...remainingSources] = sources;

  if (!source) {
    return "";
  }

  const image = await readImageBytes(source);
  const dataUrl = image ? await getPngDataUrl({ image }) : null;

  if (dataUrl) {
    return dataUrl;
  }

  return getFirstRenderableImageSrc(remainingSources);
}

/** `next/og` renders PNG data URLs reliably, but the catalog art is stored as WebP. */
async function getPngDataUrl({ image }: { image: Buffer }): Promise<string | null> {
  const { data } = await optimizeImage({ format: "png", image, quality: 92 });

  if (!data) {
    return null;
  }

  return `data:image/png;base64,${data.toString("base64")}`;
}

async function readImageBytes(source: CatalogImageSource): Promise<Buffer | null> {
  if (source.kind === "remote") {
    return fetchRemoteImage(source.url);
  }

  if (source.kind === "public") {
    return readLocalImage(join(process.cwd(), "public", source.path));
  }

  return readLocalImage(join(process.cwd(), ROOT_OPEN_GRAPH_IMAGE_PATH));
}

async function fetchRemoteImage(url: string): Promise<Buffer | null> {
  const { data } = await safeAsync(async () => {
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Image request failed with ${response.status}`);
    }

    return Buffer.from(await response.arrayBuffer());
  });

  return data;
}

async function readLocalImage(path: string): Promise<Buffer | null> {
  const { data } = await safeAsync(() => readFile(path));
  return data;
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
  const safeTitle = truncateCatalogImageText({
    language,
    maxLength: getMaxTitleLength(title),
    text: title,
  });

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
              fontSize: getTitleFontSize({ language, title: safeTitle }),
              fontWeight: getOpenGraphTitleWeight(safeTitle),
              letterSpacing: "-0.04em",
              lineHeight: 1.02,
              textWrap: "balance",
            }}
          >
            {getOpenGraphText({ language, text: safeTitle })}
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
