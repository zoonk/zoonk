import { type SupportedLocale } from "@zoonk/utils/locale";
import manifest from "./stills.json";

/**
 * Pictures of real product screens, captured from the demo routes by `pnpm --filter main
 * marketing:stills` in each language and theme: the whole screen (`hero`), a near-square crop
 * of its center for cards (`detail`), and each plate's capture at its own size (`w470`, or
 * `w470x400` when cut, from `getPlateCrop`). Content only: the frame and the stage are drawn by the page.
 */
export type StillFile = { height: number; src: string; width: number };
export type StillCrop = "detail" | "hero" | `w${number}` | `w${number}x${number}`;
/** Only a screen a feature's card or a plate shows has that crop. */
type StillTheme = { hero: StillFile } & Partial<Record<string, StillFile>>;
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
