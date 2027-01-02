import { type PieceName } from "@/lib/pieces";
import pieces from "@/lib/pieces.json";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Shot, findShots } from "@zoonk/ui/components/poster";
import { type ComponentProps } from "react";

// copied-on-purpose: each site has pictures of its own, and `PieceName` is only theirs.
export function Piece({
  name,
  ...props
}: Omit<ComponentProps<typeof Shot>, "shots"> & { name: PieceName }) {
  return <Shot shots={findShots(pieces, { locale: useAppLocale(), name })} {...props} />;
}
