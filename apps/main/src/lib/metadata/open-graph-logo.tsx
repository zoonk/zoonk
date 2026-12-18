import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Read while the module loads, as `shareCardFonts` are. */
const ICON = await readFile(join(process.cwd(), "src/app/icon.svg"));

export const OPEN_GRAPH_LOGO = `data:image/svg+xml;base64,${ICON.toString("base64")}`;

/** The logo as every share card and certificate draws it: alone, never beside the name. */
export function OpenGraphLogo({ size, src = OPEN_GRAPH_LOGO }: { size: number; src?: string }) {
  // oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image.
  return <img alt="" height={size} src={src} width={size} />;
}
