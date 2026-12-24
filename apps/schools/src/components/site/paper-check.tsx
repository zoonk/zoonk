import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Scene } from "@zoonk/ui/components/poster";
import { getExtracted } from "next-intl/server";
import { Piece } from "./pieces";

/** The English pages are read where paper cards aren't offered, so they show a paper check instead. */
export async function showsCards(): Promise<boolean> {
  return (await getAppLocale()) !== "en";
}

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
export async function ResultsScene() {
  const t = await getExtracted();

  return (
    <Scene height={780} phone={560}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "The test’s results, with the question to teach again first.",
        })}
        at={[110, 60, 380, -4]}
        cut={652}
        name="results"
        phone={[50, 20, 290, -4]}
      />
    </Scene>
  );
}
