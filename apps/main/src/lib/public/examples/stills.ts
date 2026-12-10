import { type SupportedLocale } from "@zoonk/utils/locale";
import manifest from "./stills.json";

/**
 * Pictures of real product screens, captured from the demo routes by `pnpm --filter main
 * marketing:stills` in each language and theme: the whole screen (`hero`) and a near-square crop
 * of its center for cards (`detail`). Content only: the frame and the stage are drawn by the page.
 */
export type StillFile = { height: number; src: string; width: number };
export type StillCrop = "detail" | "hero";
/** Only a screen a feature's card shows has its card's crop. */
type StillTheme = { detail?: StillFile; hero: StillFile };
type StillShots = { dark: StillTheme; light: StillTheme };

const STILLS: Readonly<Record<string, Partial<Record<string, StillShots>>>> = manifest;

export function getStill({
  crop,
  locale,
  screen,
}: {
  crop: StillCrop;
  locale: SupportedLocale;
  screen: string;
}): { dark: StillFile; light: StillFile } | null {
  const shots = STILLS[screen]?.[locale] ?? STILLS[screen]?.en;
  const dark = shots?.dark[crop];
  const light = shots?.light[crop];

  return dark && light ? { dark, light } : null;
}
