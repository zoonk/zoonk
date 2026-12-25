import { useAppLocale } from "@/i18n/use-app-locale";
import { type CastName, type PieceName } from "@/lib/pieces";
import pieces from "@/lib/pieces.json";
import { STAND_INS, type StandIn } from "@/lib/stand-ins";
import { Figure, type Placed, Shot, findShots, placeStyle } from "@zoonk/ui/components/poster";
import { type ComponentProps } from "react";

export function Piece({
  name,
  ...props
}: Omit<ComponentProps<typeof Shot>, "shots"> & { name: PieceName }) {
  return <Shot shots={findShots(pieces, { locale: useAppLocale(), name })} {...props} />;
}

export function Cast({ name, ...placed }: Placed & { eager?: boolean; name: CastName }) {
  return <Figure src={`/marketing/cast/${name}.svg`} {...placed} />;
}

/** A company's icon standing among the pieces. */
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
