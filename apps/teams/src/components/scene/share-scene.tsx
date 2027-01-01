import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Scene } from "@zoonk/ui/components/poster";
import { useExtracted } from "next-intl";
import { ANGRY_CUSTOMER } from "../look/face/our-people";
import { CoverPiece } from "./cover-piece";
import { BubblePiece, TalkFacePiece } from "./talk-pieces";
import { useTornSofa } from "./torn-sofa";

/**
 * What a shared link shows beside the headline.
 * @lintignore The studio's share card draws it.
 */
export function ShareScene() {
  const t = useExtracted();

  return (
    <Scene height={756} phone={756} width={1440}>
      <CoverPiece
        at={[690, 60, 300, -6]}
        phone={null}
        picture="bar chart"
        title={t("Excel for everyday work")}
      />
      <CoverPiece
        art={<LanguageFlag language="en" />}
        at={[770, 400, 290, 5]}
        layer={3}
        phone={null}
        title={t("English for work")}
      />
      <BubblePiece at={[1040, 70, 340, 3]} layer={4} phone={null}>
        {useTornSofa()}
      </BubblePiece>
      <TalkFacePiece person={ANGRY_CUSTOMER} at={[1080, 290, 290, 0]} mood="annoyed" phone={null} />
    </Scene>
  );
}
