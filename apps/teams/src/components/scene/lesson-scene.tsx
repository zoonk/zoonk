import { Scene } from "@zoonk/ui/components/poster";
import { useExtracted } from "next-intl";
import { Piece } from "../pieces";

/** A whole lesson's screen, since its drawing only says what it does beside its words and its button. */
export function LessonScene() {
  const t = useExtracted();

  return (
    <Scene height={820} phone={590}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "A lesson on averages: a drawing somebody moves, and what it shows.",
        })}
        at={[110, 60, 380, 3]}
        name="lesson"
        phone={[58, 20, 274, 3]}
      />
    </Scene>
  );
}
