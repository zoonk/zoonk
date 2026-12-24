import "server-only";
import { countEms } from "@/lib/certificates/certificate-layout";
import {
  getOpenGraphPieces,
  getOpenGraphText,
  getOpenGraphWordBreak,
} from "@zoonk/learner-web/lib/open-graph/word-break";
import { getContentLocale } from "@zoonk/utils/locale";
import { ImageResponse } from "next/og";
import { type ReactNode } from "react";
import { truncateCatalogImageText } from "./catalog-opengraph-description";
import { OpenGraphLogo } from "./open-graph-logo";
import { getOpenGraphTitleWeight } from "./open-graph-title-weight";
import { PAPER_COLORS } from "./paper-palette";
import { shareCardFonts } from "./share-card-fonts";
import { SHARE_CARD_SIZE } from "./share-card-image";
import { getRenderableImageSrc } from "./share-card-image-src";
import { type ShareCardTitle } from "./share-card-title";
import { SHARE_CARD_TONES, type ShareCardTone } from "./share-card-tones";

const MAX_TITLE_LENGTH = 76;
const TILE_SIZE = 440;
const CARD_INSET = 64;
const TILE_RIGHT = 56;
const ART_WIDTH = 500;
const TITLE_WIDTH = SHARE_CARD_SIZE.width - CARD_INSET - ART_WIDTH;

/** The room under the logo, which a line above the title takes some of. */
const TITLE_HEIGHT = 440;
const LEAD_HEIGHT = 66;

const LARGEST_TITLE_SIZE = 112;
const SMALLEST_TITLE_SIZE = 36;
const TITLE_SIZE_STEP = 2;
const TITLE_LINE_HEIGHT = 1.02;

/** Geist's average advance at the title's weight and tracking. */
export const NARROW_EM = 0.51;

const WORD_SPACE_EM = 0.25;

/** A word that fills its line to the last pixel wraps. */
const WORD_SLACK = 1.03;

/** Geist's letters by kind at the title's weight: one average is short for a word such as "mesmo". */
const LETTER_EM = { capital: 0.66, slim: 0.35, usual: 0.55, wide: 0.85 };

/** What a card says on its left: an optional line above the title, and the title. */
type ShareCardText = {
  language: string;
  lead?: string | null;
  title: ShareCardTitle;
  tone: ShareCardTone;
};

type CatalogOpenGraphImageParams = {
  fallbackImagePath: string;
  imageUrl?: string | null;
  language: string;
  subject: string | null;
  title: string;
  tone: ShareCardTone;
};

/**
 * A page's card in its poster's look: its color field, the title on the left and its picture on the
 * right. The title is drawn whole, so a caller whose title has no bound, such as a course's, cuts it
 * first.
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
  title,
  ...text
}: CatalogOpenGraphImageParams) {
  const imageSrc = await getRenderableImageSrc({ fallbackImagePath, imageUrl });

  return createShareCardImage({
    ...text,
    art: <CoverTile src={imageSrc} />,
    lead: subject,
    title: {
      lead: truncateCatalogImageText({
        language: text.language,
        maxLength: getMaxTitleLength(title),
        text: title,
      }),
    },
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

function getLetterEm(letter: string): number {
  if (/[mwMW]/u.test(letter)) {
    return LETTER_EM.wide;
  }

  if (/[fijlrt.,:;!'’|]/u.test(letter)) {
    return LETTER_EM.slim;
  }

  return countEms({
    narrow: /\p{Lu}/u.test(letter) ? LETTER_EM.capital : LETTER_EM.usual,
    text: letter,
  });
}

function getWordEms(word: string): number {
  let ems = 0;

  for (const letter of word) {
    ems += getLetterEm(letter);
  }

  return ems * WORD_SLACK;
}

/** How many lines the words take, filled one after another as Satori fills them. */
function getLines({
  language,
  size,
  text,
}: {
  language: string;
  size: number;
  text: string;
}): number {
  const room = TITLE_WIDTH / size;
  const space = getContentLocale(language) === "ja" ? 0 : WORD_SPACE_EM;
  const words = getOpenGraphPieces({ language, text }).map((piece) => getWordEms(piece));

  const { lines } = words.reduce(
    ({ lines: count, used }, word) =>
      used + space + word <= room
        ? { lines: count, used: used + space + word }
        : { lines: word <= room ? count + 1 : Infinity, used: word },
    { lines: 0, used: Infinity },
  );

  return lines;
}

/** The largest size whose every word fits its line and whose lines all fit under the logo. */
function getTitleFontSize({
  hasLead,
  language,
  title,
}: {
  hasLead: boolean;
  language: string;
  title: ShareCardTitle;
}): number {
  const room = TITLE_HEIGHT - (hasLead ? LEAD_HEIGHT : 0);
  const halves = [title.lead, title.accent ?? ""].filter(Boolean);
  let size = LARGEST_TITLE_SIZE;

  while (
    size > SMALLEST_TITLE_SIZE &&
    halves.reduce((sum, text) => sum + getLines({ language, size, text }), 0) *
      size *
      TITLE_LINE_HEIGHT >
      room
  ) {
    size -= TITLE_SIZE_STEP;
  }

  return size;
}

/** A white card lying on the field, with rounded corners and the posters' tilt. */
export function ArtTile({ children, tilt = 3 }: { children: ReactNode; tilt?: number }) {
  return (
    <div
      style={{
        alignItems: "center",
        background: PAPER_COLORS.paper,
        borderRadius: 56,
        bottom: (SHARE_CARD_SIZE.height - TILE_SIZE) / 2,
        boxShadow: "0 24px 60px rgba(0, 21, 85, 0.22)",
        color: PAPER_COLORS.ink,
        display: "flex",
        height: TILE_SIZE,
        justifyContent: "center",
        overflow: "hidden",
        position: "absolute",
        right: TILE_RIGHT,
        transform: `rotate(${tilt}deg)`,
        width: TILE_SIZE,
      }}
    >
      {children}
    </div>
  );
}

/** A course's or a subject's picture on its card. */
export function CoverTile({ src }: { src: string }) {
  return (
    <ArtTile>
      {/* oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image. */}
      <img alt="" src={src} style={{ height: "100%", objectFit: "cover", width: "100%" }} />
    </ArtTile>
  );
}

/** The ground every card stands on: its tone's field, with the posters' dots on a deep one. */
export function ShareCardField({
  children,
  language,
  tone,
}: {
  children: ReactNode;
  language: string;
  tone: ShareCardTone;
}) {
  const { field, ink } = SHARE_CARD_TONES[tone];
  const deep = tone === "blue" || tone === "violet";

  return (
    <div
      style={{
        backgroundImage: field,
        color: ink,
        display: "flex",
        fontFamily: "Geist",
        height: "100%",
        position: "relative",
        width: "100%",
        wordBreak: getOpenGraphWordBreak(language),
      }}
    >
      {deep && (
        <div
          style={{
            backgroundImage: "radial-gradient(circle at center, #ffffff 6%, transparent 7%)",
            backgroundSize: "20px 20px",
            height: "100%",
            left: 0,
            opacity: 0.16,
            position: "absolute",
            top: 0,
            width: "100%",
          }}
        />
      )}
      {children}
    </div>
  );
}

export function TitleHalf({
  centered = false,
  color,
  language,
  text,
}: {
  centered?: boolean;
  color?: string;
  language: string;
  text: string;
}) {
  return (
    <div
      style={{
        color,
        display: "flex",
        flexWrap: "wrap",
        // Not balanced: Satori then adds a line the title's size left no room for.
        ...(centered && { justifyContent: "center", width: "100%" }),
      }}
    >
      {getOpenGraphText({ language, text })}
    </div>
  );
}

function ShareCardLayout({ art, language, lead, title, tone }: ShareCardText & { art: ReactNode }) {
  const { accent, muted } = SHARE_CARD_TONES[tone];

  return (
    <ShareCardField language={language} tone={tone}>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          padding: `56px 0 60px ${CARD_INSET}px`,
          width: CARD_INSET + TITLE_WIDTH,
        }}
      >
        <OpenGraphLogo size={44} tone={tone} />

        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
          {lead && (
            <span
              style={{
                color: muted,
                fontSize: 34,
                fontWeight: 500,
                letterSpacing: "-0.02em",
                marginBottom: 20,
              }}
            >
              {lead}
            </span>
          )}

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: getTitleFontSize({ hasLead: Boolean(lead), language, title }),
              fontWeight: getOpenGraphTitleWeight(`${title.lead}${title.accent ?? ""}`),
              letterSpacing: "-0.05em",
              lineHeight: TITLE_LINE_HEIGHT,
            }}
          >
            <TitleHalf language={language} text={title.lead} />
            {title.accent && <TitleHalf color={accent} language={language} text={title.accent} />}
          </div>
        </div>
      </div>

      {art}
    </ShareCardField>
  );
}
