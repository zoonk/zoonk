import { type PlateCrop } from "@/lib/public/plate-stills";
import { type SupportedLocale } from "@zoonk/utils/locale";
import manifest from "./stills.json";

/**
 * Pictures of real product screens, captured from the demo routes by `pnpm --filter main
 * marketing:stills` in each language and theme: each plate's capture at its own size (`w470`, or
 * `w470x400` when cut, from `getPlateCrop`). Content only: the frame and the stage are drawn by
 * the page.
 */
export type StillFile = {
  height: number;
  planRows?: { following: number; lesson: number; practice: number; review: number };
  src: string;
  width: number;
};

type StillShots = {
  dark: Partial<Record<string, StillFile>>;
  light: Partial<Record<string, StillFile>>;
};

const STILLS: Readonly<Record<string, Partial<Record<string, StillShots>>>> = manifest;

export function getStill({
  crop,
  locale,
  screen,
}: {
  crop: PlateCrop;
  locale: SupportedLocale;
  screen: string;
}): { dark: StillFile; light: StillFile } | null {
  const shots = STILLS[screen]?.[locale] ?? STILLS[screen]?.en;
  const dark = shots?.dark[crop];
  const light = shots?.light[crop];

  return dark && light ? { dark, light } : null;
}
