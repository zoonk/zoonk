import "server-only";
import { join } from "node:path";

/** Every app sits two folders below the root, and their bundles trace this folder (`next.config.ts`). */
const FONTS_DIR = join(process.cwd(), "../../packages/core/src/images/fonts");

/**
 * Pango, which draws the text of every picture sharp makes, finds fonts only through fontconfig,
 * which reads where they are from the environment the first time text is drawn: Vercel's runtime has
 * no system fonts, and on macOS Pango would use CoreText and the machine's fonts instead. Call it
 * before drawing text.
 */
export function loadBundledFonts(): void {
  process.env.FONTCONFIG_FILE = join(FONTS_DIR, "fonts.conf");
  process.env.PANGOCAIRO_BACKEND = "fc";
}
