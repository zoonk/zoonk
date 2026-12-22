import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SHARE_CARD_TONES, type ShareCardTone } from "./share-card-tones";

/** Read while the module loads, as `shareCardFonts` are. */
const ICON = await readFile(join(process.cwd(), "src/app/icon.svg"), "utf8");
const ICON_INK = "#171717";
const ICON_BOLT = "#fff";

function toDataUrl(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const OPEN_GRAPH_LOGO = toDataUrl(ICON);

/** On a color field the logo takes the field's ink, and its bolt the field's own start. */
function getToneLogo(tone: ShareCardTone): string {
  const { ink, solid } = SHARE_CARD_TONES[tone];

  return toDataUrl(
    ICON.replace(`fill="${ICON_BOLT}"`, `fill="${solid}"`).replace(
      `fill="${ICON_INK}"`,
      `fill="${ink}"`,
    ),
  );
}

/** The logo as every share card and certificate draws it: alone, never beside the name. */
export function OpenGraphLogo({ size, tone }: { size: number; tone?: ShareCardTone }) {
  const src = tone ? getToneLogo(tone) : OPEN_GRAPH_LOGO;

  // oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image.
  return <img alt="" height={size} src={src} width={size} />;
}
