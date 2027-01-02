import { Scene } from "@zoonk/ui/components/poster";
import { getExtracted } from "next-intl/server";
import { showsCards } from "./own-place";
import { Piece } from "./pieces";

export async function SheetScene() {
  const t = await getExtracted();

  return (
    <Scene height={860} phone={620}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "A phone reading a paper test.",
        })}
        at={[70, 60, 360, 4]}
        name="paper"
        phone={[55, 20, 260, 4]}
      />
    </Scene>
  );
}

/** What a pile of tests says, alone where the sheet itself is already on the page. */
async function ResultsScene() {
  const t = await getExtracted();

  return (
    <Scene height={745} phone={515}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "The test’s results, with the question to teach again first.",
        })}
        at={[110, 60, 380, -4]}
        cut={610}
        name="results"
        phone={[50, 20, 290, -4]}
      />
    </Scene>
  );
}

/** A pile read by the phone and what it says. Without the camera, only what it says. */
export async function PaperScene() {
  const [t, hasCards] = await Promise.all([getExtracted(), showsCards()]);

  return hasCards ? (
    <Scene height={880} phone={640}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "A phone reading a paper test.",
        })}
        at={[0, 80, 330, -5]}
        name="paper"
        phone={[14, 20, 220, -5]}
      />
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "The test’s results, with the question to teach again first.",
        })}
        at={[280, 200, 330, 4]}
        cut={610}
        layer={3}
        name="results"
        phone={[156, 180, 215, 4]}
      />
    </Scene>
  ) : (
    <ResultsScene />
  );
}

export async function AiScene() {
  const t = await getExtracted();

  return (
    <Scene height={820} phone={580}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "What AI may and may never do in the school.",
        })}
        at={[110, 60, 380, 4]}
        cut={660}
        name="ai"
        phone={[50, 20, 290, 4]}
      />
    </Scene>
  );
}

export async function ReportScene() {
  const t = await getExtracted();

  return (
    <Scene height={590} phone={410}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "A child’s report, as their family opens it.",
        })}
        at={[110, 60, 380, 4]}
        cut={456}
        name="report"
        phone={[50, 20, 290, 4]}
      />
    </Scene>
  );
}
