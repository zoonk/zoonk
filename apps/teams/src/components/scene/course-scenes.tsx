import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Scene } from "@zoonk/ui/components/poster";
import { useExtracted } from "next-intl";
import { CoverPiece } from "./cover-piece";
import { FacePiece, FacesPiece } from "./face-piece";
import { FINCH_TEAM } from "./finch-team";

/** Subjects of every kind, each as its cover. */
export function WallScene() {
  const t = useExtracted();

  return (
    <Scene height={780} phone={440}>
      <CoverPiece
        at={[344, 24, 270, 7]}
        picture="price tag"
        phone={[206, 4, 176, 7]}
        title={t("When they ask for a discount")}
      />
      <CoverPiece
        at={[4, 64, 320, -6]}
        layer={3}
        picture="bar chart"
        phone={[6, 24, 192, -6]}
        title={t("Excel for everyday work")}
      />
      <CoverPiece
        art={<LanguageFlag className="h-auto w-2/5" language="en" />}
        at={[312, 318, 320, -3]}
        layer={4}
        phone={[196, 206, 184, -3]}
        title={t("English for work")}
      />
      <CoverPiece
        at={[20, 372, 290, 4]}
        picture="compass rose"
        phone={[16, 232, 172, 4]}
        title={t("Your first month as a lead")}
      />
      <CoverPiece
        at={[150, 612, 320, -5]}
        layer={5}
        picture="megaphone"
        phone={null}
        title={t("Say it to a whole room")}
      />
    </Scene>
  );
}

/** One a company gave, with who has done it, and one somebody picked. */
export function PickScene() {
  const t = useExtracted();
  const { carla, leo, maya, nina } = FINCH_TEAM;

  return (
    <Scene height={780} phone={600}>
      <CoverPiece
        at={[0, 60, 340, -5]}
        picture="bar chart"
        phone={[10, 24, 220, -5]}
        title={t("Excel for everyday work")}
      >
        <PeopleMeter className="teams-meter" done={2} total={4} underWay={1} />
      </CoverPiece>
      <FacesPiece
        at={[40, 400, 260, 3]}
        layer={4}
        people={[maya, leo, nina, carla]}
        phone={[18, 254, 186, 3]}
      />
      <CoverPiece
        at={[296, 372, 320, 5]}
        ground="conversation"
        layer={3}
        picture="guitar"
        phone={[168, 320, 212, 5]}
        title={t({
          description:
            "A course somebody picked for themselves, in a picture of a space only they see: playing the guitar.",
          message: "My first song",
        })}
      />
      <FacePiece
        at={[524, 316, 110, 5]}
        layer={5}
        person={FINCH_TEAM.hugo}
        phone={[312, 284, 72, 5]}
      />
    </Scene>
  );
}

/** One person, and everything they can take. */
export function PriceScene() {
  return (
    <Scene height={760} phone={470}>
      <CoverPiece at={[10, 90, 210, -7]} picture="bar chart" phone={[10, 30, 130, -7]} />
      <CoverPiece at={[206, 40, 200, 3]} picture="envelope" phone={[130, 4, 126, 3]} />
      <CoverPiece at={[396, 100, 210, 7]} picture="handshake" phone={[250, 34, 130, 7]} />
      <CoverPiece at={[-10, 320, 200, 5]} picture="telephone" phone={[2, 168, 120, 5]} />
      <CoverPiece at={[420, 330, 200, -5]} picture="umbrella" phone={[268, 178, 120, -5]} />
      <CoverPiece at={[40, 530, 210, -4]} picture="pie chart" phone={[20, 300, 130, -4]} />
      <CoverPiece at={[240, 590, 190, 4]} picture="mirror" phone={[146, 336, 116, 4]} />
      <CoverPiece at={[400, 540, 210, 5]} picture="price tag" phone={[254, 306, 130, 5]} />
      <FacePiece
        at={[180, 250, 260, 0]}
        layer={5}
        person={FINCH_TEAM.nina}
        phone={[118, 142, 156, 0]}
      />
    </Scene>
  );
}
