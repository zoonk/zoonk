import { useAppLocale } from "@/i18n/use-app-locale";
import { type CastName, type PieceName } from "@/lib/pieces";
import manifest from "@/lib/pieces.json";
import { Figure, type Placed, Shot, type Shots, getCastHeight } from "@zoonk/ui/components/poster";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type ComponentProps } from "react";

/** Written by `pnpm --filter studio marketing:brand-stills`. */
const SCREENS: Readonly<Record<string, Partial<Record<string, Shots>>>> = manifest.screens;

/** One of the site's screens (`pieces.ts`), in the visitor's language. */
export function Piece({
  name,
  ...props
}: Omit<ComponentProps<typeof Shot>, "shots"> & { name: PieceName }) {
  const locale = useAppLocale();
  const shots = SCREENS[name]?.[locale] ?? SCREENS[name]?.[DEFAULT_LOCALE];

  if (!shots) {
    throw new Error(`No picture of ${name}: run marketing:brand-stills`);
  }

  return <Shot shots={shots} {...props} />;
}

export function Cast({ name, ...placed }: Placed & { eager?: boolean; name: CastName }) {
  return <Figure height={getCastHeight(name)} src={`/marketing/cast/${name}.svg`} {...placed} />;
}
