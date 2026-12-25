import { useExtracted } from "next-intl";
import { Piece } from "./pieces";

export function SalesCallPiece() {
  const t = useExtracted();

  return (
    <Piece
      alt={t({
        description: "Describes a picture for people who can't see it.",
        message: "A practice call with a hotel that wants a discount.",
      })}
      at={[0, 70, 330, -5]}
      name="salesCall"
      phone={[14, 20, 220, -5]}
    />
  );
}
