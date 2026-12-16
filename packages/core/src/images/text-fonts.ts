import "server-only";
import { accessSync } from "node:fs";
import { join } from "node:path";

/** Every app sits two folders below the root, and their bundles trace this folder (`next.config.ts`). */
const FONTS_DIR = join(process.cwd(), "../../packages/core/src/images/fonts");

/**
 * Pango, which draws the text of every picture sharp makes, finds fonts only through fontconfig,
 * which reads where they are from the environment the first time text is drawn: Vercel's runtime has
 * no system fonts, and on macOS Pango would use CoreText and the machine's fonts instead. Call it
 * before drawing text. A bundle that left the fonts out throws here, since Pango would draw empty
 * boxes without a word.
 */
export function loadBundledFonts(): void {
  const config = join(FONTS_DIR, "fonts.conf");
  accessSync(config);
  process.env.FONTCONFIG_FILE = config;
  process.env.PANGOCAIRO_BACKEND = "fc";
}
