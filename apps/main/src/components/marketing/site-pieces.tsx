import { getAppLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import {
  type ExampleMindMapId,
  getExampleMindMap,
} from "@/lib/public/examples/mind-maps/example-mind-maps";
import { type StillFile, getStill } from "@/lib/public/examples/stills";
import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { PLATES, type PlateName, getPlateCrop } from "@/lib/public/plate-stills";
import { cn } from "@zoonk/ui/lib/utils";
import Image, { getImageProps } from "next/image";
import { type ReactNode } from "react";

const PHONE = "(width < 36rem)";
const TABLET = "(width < 64rem)";
const DARK = "(prefers-color-scheme: dark)";

/** A capture is saved at two device pixels for each of the plate's. */
const SCALE = 2;

/**
 * One capture's image props at its plate's size. The file itself is served, never a resized copy:
 * a 2x screen draws the capture's own pixels and a 1x screen halves them exactly, where the image
 * service's nearest width (640 for a 470px plate) made the browser resize it a second time and
 * blurred its words.
 */
function stillProps(alt: string, still: StillFile) {
  const width = still.width / SCALE;
  const height = still.height / SCALE;

  return getImageProps({ alt, height, src: still.src, unoptimized: true, width }).props;
}

/**
 * A real screen of the product: the capture made at its plate's own width on a laptop, a tablet
 * and a phone, in the visitor's language, dark on a dark device. No product code ships with it. `alt`
 * says in one sentence what the screen shows.
 */
async function StillPicture({ alt, name }: { alt: string; name: PlateName }) {
  const plate = PLATES[name];
  const locale = await getAppLocale();
  const screen = plate.screen;

  const laptop = getStill({ crop: getPlateCrop(plate.laptop), locale, screen });
  const tablet = getStill({ crop: getPlateCrop(plate.tablet), locale, screen });
  const phone = getStill({ crop: getPlateCrop(plate.phone), locale, screen });

  if (!laptop || !tablet || !phone) {
    return null;
  }

  const sources = [
    { media: `${PHONE} and ${DARK}`, props: stillProps(alt, phone.dark) },
    { media: PHONE, props: stillProps(alt, phone.light) },
    { media: `${TABLET} and ${DARK}`, props: stillProps(alt, tablet.dark) },
    { media: TABLET, props: stillProps(alt, tablet.light) },
    { media: DARK, props: stillProps(alt, laptop.dark) },
  ];

  return (
    <picture>
      {sources.map(({ media, props }) => (
        <source
          height={props.height}
          key={media}
          media={media}
          srcSet={props.src}
          width={props.width}
        />
      ))}
      <img {...stillProps(alt, laptop.light)} alt={alt} />
    </picture>
  );
}

/** A real screen in the plate's ring and shadow; `center` holds a card-like screen in a taller row's middle. */
export function Plate({
  alt,
  center = false,
  className,
  name,
}: {
  alt: string;
  center?: boolean;
  className?: string;
  name: PlateName;
}) {
  return (
    <div className={cn("st-plate", className)} data-center={center || undefined}>
      <StillPicture alt={alt} name={name} />
    </div>
  );
}

/** Two screens side by side in one plate, a rule between: what the learner did, what they got. */
export function SplitPlate({
  first,
  second,
}: {
  first: { alt: string; name: PlateName };
  second: { alt: string; name: PlateName };
}) {
  return (
    <div className="st-plate">
      <div className="st-split">
        <StillPicture alt={first.alt} name={first.name} />
        <i aria-hidden="true" />
        <StillPicture alt={second.alt} name={second.name} />
      </div>
    </div>
  );
}

/**
 * One of the two real mind maps, never framed, cropped or scaled past its pixels. In dark it lies
 * on its own white sheet, so it reads as a page laid on the desk.
 */
export async function MapPicture({
  alt,
  className,
  id,
}: {
  alt: string;
  className?: string;
  id: ExampleMindMapId;
}) {
  const { picture } = getExampleMindMap({ id, locale: await getAppLocale() });

  if (!picture) {
    return null;
  }

  return (
    <div className={cn("st-map", className)}>
      <Image
        alt={alt}
        height={picture.height}
        sizes="(width < 64rem) 100vw, 486px"
        src={picture.url}
        width={picture.width}
      />
    </div>
  );
}

/** A scene: what the learner did, a hairline stem, what they got. */
export function Scene({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("st-scene", className)}>{children}</div>;
}

export function Stem({ center = false }: { center?: boolean }) {
  return <i aria-hidden="true" className="st-stem" data-center={center || undefined} />;
}

/** What the learner typed, as a chip at a scene's top: "I want to" and their words. */
export function Said({ lead, words }: { lead: string; words: ReactNode }) {
  return (
    <p className="st-said">
      <span>{lead}</span>
      {words}
    </p>
  );
}

/**
 * A tool's box, drawn small as the door into the tool: its words and its button. The whole box is
 * a link to the tool's page, where the real box takes the visitor's words.
 */
export function ToolDoor({
  action,
  framed = true,
  href,
  lead,
  words,
}: {
  action: string;
  framed?: boolean;
  href: ReturnType<typeof getFeatureHref>;
  lead: string;
  words: string;
}) {
  return (
    <Link className={cn("st-door", framed && "st-plate")} href={href}>
      <span className="st-door-box">
        <span className="st-door-say">
          <b>{lead}</b> <span>{words}</span>
        </span>
        <span className="st-door-go">{action}</span>
      </span>
    </Link>
  );
}

export type FeatureRow = { line: string; name: string; slug: FeatureSlug };

/**
 * Feature rows: each feature's name and its line, joined by hairlines, each a link to its page.
 * `stacked` puts the line under its name on a phone, for lines too long to share a row there.
 */
export function FeatureRows({
  rows,
  stacked = false,
}: {
  rows: readonly FeatureRow[];
  stacked?: boolean;
}) {
  return (
    <div className="st-links" data-stacked={stacked || undefined}>
      {rows.map((row) => (
        <Link href={getFeatureHref(row.slug)} key={row.slug}>
          <b className="font-medium">{row.name}</b>
          <span>{row.line}</span>
        </Link>
      ))}
    </div>
  );
}

/** A numbered section's header: its number on a short hairline, then its word. */
export function SectionNumber({ name, number }: { name: string; number?: string }) {
  return (
    <p className="st-num">
      {number && <i>{number}</i>}
      <b>{name}</b>
    </p>
  );
}

/**
 * A chapter: its text on five columns beside a scene on five, two empty between. `flip` puts the
 * scene first on a laptop; a phone always reads the text first.
 */
export function Chapter({
  children,
  flip = false,
  scene,
}: {
  children: ReactNode;
  flip?: boolean;
  scene: ReactNode;
}) {
  return (
    <section className="st-sec st-chapter st-wrap st-grid" data-flip={flip || undefined}>
      <div className="st-txt">{children}</div>
      {scene}
    </section>
  );
}

/** A longer pair of words can't share a 320px phone's line, where a box around it only pushes its first word down. */
const LONGEST_PAIR = 22;

/**
 * A statement's sentence in full ink; the rest of the statement is faint. Its last two words share
 * one box, which the statement's closing sentence moves to a new line whole.
 */
export function ink(chunks: ReactNode) {
  const parts = [chunks].flat();
  const last = parts.at(-1);
  const end = typeof last === "string" ? last.search(/\S+\s+\S+\s*$/u) : -1;

  if (typeof last !== "string" || end === -1 || last.length - end > LONGEST_PAIR) {
    return <b>{chunks}</b>;
  }

  return (
    <b>
      {parts.slice(0, -1)}
      {last.slice(0, end)}
      <span className="st-statement-end">{last.slice(end)}</span>
    </b>
  );
}

/** The pain in one two-tone paragraph: the ink sentences in `<b>`, the rest in faint ink. */
export function Statement({ children }: { children: ReactNode }) {
  return (
    <section className="st-sec st-wrap st-grid">
      <p className="st-statement st-trim" data-slot="statement">
        {children}
      </p>
    </section>
  );
}
