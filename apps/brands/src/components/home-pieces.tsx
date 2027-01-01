import { Scene } from "@zoonk/ui/components/poster";
import { useExtracted } from "next-intl";
import { Piece } from "./pieces";

export function HeroPieces() {
  const t = useExtracted();

  return (
    <Scene height={760} phone={520}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message:
            "A roastery’s lesson: a photo of a coffee bag, with a ring on the clip to press.",
        })}
        at={[52, 110, 270, -7]}
        eager
        name="freshBag"
        phone={[-24, 60, 200, -7]}
      />
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message:
            "A booking app’s lesson: its real screen, with a ring on the switch to turn on and one line that says so.",
        })}
        at={[236, 20, 364, 3]}
        eager
        layer={3}
        name="reminders"
        phone={[124, 10, 262, 3]}
      />
    </Scene>
  );
}
