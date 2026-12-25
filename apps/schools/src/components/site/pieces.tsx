import { type CastName, type PieceName } from "@/lib/pieces";
import manifest from "@/lib/pieces.json";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CastFigure, type CastPose, type SitePiece, SiteShot } from "@zoonk/ui/components/poster";

/** One of the site's screens (`pieces.ts`), in the reader's language when it has been captured in it. */
export function Piece(piece: SitePiece<PieceName>) {
  return <SiteShot locale={useAppLocale()} screens={manifest.screens} {...piece} />;
}

export function Cast(pose: CastPose<CastName>) {
  return <CastFigure {...pose} />;
}
