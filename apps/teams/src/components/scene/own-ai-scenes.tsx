import { CourseChip } from "@zoonk/learn/_components/course-cover";
import { Scene } from "@zoonk/ui/components/poster";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CoverPiece } from "./cover-piece";
import { FacePiece, FacesPiece } from "./face-piece";
import { FINCH_GROUND, FINCH_TEAM } from "./finch-team";
import { Lying } from "./lying";
import { AnswerPiece } from "./talk-pieces";
import { useRefundsTitle } from "./use-refunds-title";

/** A sentence to the AI a company has already, and the course that comes back. */
export function AskedScene() {
  const t = useExtracted();
  const { elena, leo, maya, nina } = FINCH_TEAM;

  return (
    <Scene height={780} phone={500}>
      <AnswerPiece at={[60, 70, 480, 2]} layer={4} phone={[40, 16, 310, 2]}>
        {t({
          description: "What somebody types to the AI their company already uses, such as Claude.",
          message: "Our return policy changed. Make a course for Support, by Friday.",
        })}
      </AnswerPiece>
      <CoverPiece
        at={[30, 300, 380, -4]}
        ground={FINCH_GROUND}
        picture="receipt"
        phone={[18, 166, 248, -4]}
        title={useRefundsTitle()}
      />
      <FacesPiece
        at={[310, 620, 270, 4]}
        layer={5}
        people={[leo, nina, maya, elena]}
        phone={[190, 396, 180, 4]}
      />
    </Scene>
  );
}

/** A draft in gray, and the same course once a person said yes. */
export function ApprovedScene() {
  const t = useExtracted();
  const title = useRefundsTitle();

  return (
    <Scene height={800} phone={550}>
      <CoverPiece
        at={[10, 70, 320, -6]}
        chip={
          <CourseChip className="teams-chip">
            {t({ description: "On a course nobody has approved yet.", message: "Draft" })}
          </CourseChip>
        }
        isDraft
        picture="receipt"
        phone={[12, 20, 210, -6]}
        title={title}
      />
      <CoverPiece
        at={[230, 350, 360, 4]}
        ground={FINCH_GROUND}
        layer={3}
        picture="receipt"
        phone={[142, 220, 236, 4]}
        title={title}
      />
      <FacePiece
        at={[130, 500, 170, 0]}
        layer={5}
        person={FINCH_TEAM.maya}
        phone={[70, 330, 112, 0]}
      />
      <Lying at={[256, 610, 64, 0]} className="teams-again" layer={6} phone={[152, 402, 42, 0]}>
        <CheckIcon aria-hidden="true" />
      </Lying>
    </Scene>
  );
}
