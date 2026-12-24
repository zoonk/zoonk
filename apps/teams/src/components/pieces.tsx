import { type PieceName } from "@/lib/pieces";
import manifest from "@/lib/pieces.json";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Shot, type Shots } from "@zoonk/ui/components/poster";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type ComponentProps } from "react";

/** Written by `pnpm --filter studio marketing:site-stills --site teams`. */
const SCREENS: Readonly<Record<string, Partial<Record<string, Shots>>>> = manifest.screens;

/** One of the site's screens (`pieces.ts`), in the reader's language when it has been captured in it. */
export function Piece({
  name,
  ...props
}: Omit<ComponentProps<typeof Shot>, "shots"> & { name: PieceName }) {
  const locale = useAppLocale();
  const shots = SCREENS[name]?.[locale] ?? SCREENS[name]?.[DEFAULT_LOCALE];

  if (!shots) {
    throw new Error(`No picture of ${name}: run marketing:site-stills`);
  }

  return <Shot shots={shots} {...props} />;
}
