import { useAppLocale } from "@/i18n/use-app-locale";
import { type CastName, type PieceName } from "@/lib/pieces";
import manifest from "@/lib/pieces.json";
import { STAND_INS, type StandIn } from "@/lib/stand-ins";
import { Figure, type Placed, Shot, type Shots, placeStyle } from "@zoonk/ui/components/poster";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { type ComponentProps } from "react";

/** Written by `pnpm --filter studio marketing:site-stills --site brands`. */
const SCREENS: Readonly<Record<string, Partial<Record<string, Shots>>>> = manifest.screens;

/** One of the site's screens (`pieces.ts`), in the visitor's language. */
export function Piece({
  name,
  ...props
}: Omit<ComponentProps<typeof Shot>, "shots"> & { name: PieceName }) {
  const locale = useAppLocale();
  const shots = SCREENS[name]?.[locale] ?? SCREENS[name]?.[DEFAULT_LOCALE];

  if (!shots) {
    throw new Error(`No picture of ${name}: run marketing:site-stills --site brands`);
  }

  return <Shot shots={shots} {...props} />;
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
