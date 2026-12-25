import { useAppLocale } from "@/i18n/use-app-locale";
import { type CastName, type PieceName } from "@/lib/pieces";
import manifest from "@/lib/pieces.json";
import { STAND_INS, type StandIn } from "@/lib/stand-ins";
import {
  CastFigure,
  type CastPose,
  type Placed,
  type SitePiece,
  SiteShot,
  placeStyle,
} from "@zoonk/ui/components/poster";

/** One of the site's screens (`pieces.ts`), in the visitor's language. */
export function Piece(piece: SitePiece<PieceName>) {
  return <SiteShot locale={useAppLocale()} screens={manifest.screens} {...piece} />;
}

export function Cast(pose: CastPose<CastName>) {
  return <CastFigure {...pose} />;
}

export function Mark({ company, ...placed }: Placed & { company: StandIn }) {
  const { color, icon: Icon } = STAND_INS[company];

  return (
    <div
      className="st-figure"
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    >
      <span className="brands-mark" style={{ background: color }}>
        <Icon aria-hidden="true" />
      </span>
    </div>
  );
}
