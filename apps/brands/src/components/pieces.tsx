import { useAppLocale } from "@/i18n/use-app-locale";
import { type CastName, type PieceName } from "@/lib/pieces";
import manifest from "@/lib/pieces.json";
import { CastFigure, type SitePiece, SiteShot } from "@zoonk/ui/components/poster";

/** One of the site's screens (`pieces.ts`), in the visitor's language. */
export function Piece(piece: SitePiece<PieceName>) {
  return <SiteShot locale={useAppLocale()} screens={manifest.screens} {...piece} />;
}

export const Cast = CastFigure<CastName>;
