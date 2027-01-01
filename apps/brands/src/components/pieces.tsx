import { useAppLocale } from "@/i18n/use-app-locale";
import { type CastName, type PieceName } from "@/lib/pieces";
import pieces from "@/lib/pieces.json";
import { Figure, type Placed, Shot, findShots } from "@zoonk/ui/components/poster";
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
