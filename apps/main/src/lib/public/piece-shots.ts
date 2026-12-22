import { type SupportedLocale } from "@zoonk/utils/locale";
import { type PieceName } from "./pieces";
import manifest from "./pieces.json";

type PieceFile = { height: number; src: string; width: number };
type PieceShots = { dark: PieceFile; light: PieceFile };

/** Written by `pnpm --filter studio marketing:stills` from `pieces.ts`. */
const PIECES: {
  screens: Readonly<Record<string, Partial<Record<string, PieceShots>>>>;
  tools: Readonly<Record<string, PieceShots>>;
} = manifest;

/** A piece's picture in the visitor's language; a tool with no words has one for everyone. */
export function getPieceShots({
  locale,
  name,
}: {
  locale: SupportedLocale;
  name: PieceName;
}): PieceShots {
  const shots = PIECES.tools[name] ?? PIECES.screens[name]?.[locale];

  if (!shots) {
    throw new Error(`No picture of ${name} in ${locale}: run marketing:stills`);
  }

  return shots;
}
