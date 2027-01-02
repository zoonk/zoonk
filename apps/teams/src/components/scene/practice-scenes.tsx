import { Scene } from "@zoonk/ui/components/poster";
import { EyeOffIcon, RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ANGRY_CUSTOMER } from "../look/face/our-people";
import { CoverPiece } from "./cover-piece";
import { FacePiece } from "./face-piece";
import { FINCH_TEAM } from "./finch-team";
import { Lying } from "./lying";
import { AnswerPiece, BubblePiece, TalkFacePiece } from "./talk-pieces";
import { useTornSofa } from "./torn-sofa";

/** The person who wants an answer, as large as the screen allows. */
export function WaitingScene() {
  return (
    <Scene height={780} phone={430}>
      <BubblePiece at={[90, 60, 430, 2]} layer={3} phone={[56, 16, 280, 2]}>
        {useTornSofa()}
      </BubblePiece>
      <TalkFacePiece
        person={ANGRY_CUSTOMER}
        at={[120, 250, 380, 0]}
        mood="annoyed"
        phone={[84, 150, 224, 0]}
      />
    </Scene>
  );
}

/** She left, and the same moment comes back. */
export function MomentScene() {
  const t = useExtracted();

  return (
    <Scene height={800} phone={560}>
      <BubblePiece at={[20, 60, 300, -3]} layer={3} phone={[14, 16, 196, -3]}>
        {t({
          description:
            "In a practice call, the last thing an AI customer says before she hangs up: nobody solved her problem.",
          message: "Forget it. I’ll buy it somewhere else.",
        })}
      </BubblePiece>
      <TalkFacePiece
        person={ANGRY_CUSTOMER}
        at={[40, 236, 210, 0]}
        mood="gone"
        phone={[30, 138, 136, 0]}
      />
      <Lying at={[262, 262, 112, -6]} className="teams-again" layer={4} phone={[172, 168, 76, -6]}>
        <RotateCcwIcon aria-hidden="true" />
      </Lying>
      <BubblePiece at={[290, 424, 300, 3]} layer={3} phone={[180, 300, 196, 3]}>
        {t({
          description:
            "In a practice call, what an AI customer says when somebody asks the right question: she needs her sofa by Saturday.",
          message: "I need it by Saturday. It’s my mother’s birthday.",
        })}
      </BubblePiece>
      <TalkFacePiece
        person={ANGRY_CUSTOMER}
        at={[324, 566, 220, 0]}
        mood="listening"
        phone={[208, 420, 144, 0]}
      />
    </Scene>
  );
}

const TESSA = { age: 29, gender: "woman", name: "Tessa Quinn" } as const;
const ARTHUR = { age: 67, gender: "man", name: "Arthur Webb" } as const;

/** Somebody a company wrote: what they say, and what only the company knows. */
export function CustomerScene() {
  const t = useExtracted();

  return (
    <Scene height={780} phone={540}>
      <TalkFacePiece
        person={ARTHUR}
        at={[380, 50, 190, 4]}
        mood="listening"
        phone={[252, 20, 118, 4]}
      />
      <BubblePiece at={[20, 80, 340, -3]} layer={4} phone={[14, 30, 222, -3]}>
        {t({
          description:
            "What an invented driver says first in a practice a company wrote: she parked where its truck has to come in.",
          message: "I’ll only be five minutes. What’s the problem?",
        })}
      </BubblePiece>
      <TalkFacePiece
        person={TESSA}
        at={[50, 270, 280, 0]}
        mood="annoyed"
        phone={[36, 164, 180, 0]}
      />
      <Lying at={[240, 500, 350, 4]} className="teams-wrong" layer={3} phone={[146, 320, 232, 4]}>
        <div>
          <EyeOffIcon aria-hidden="true" />
          <b>
            {t({
              description:
                "Over what an invented person hides in a practice call, which whoever practices has to find out.",
              message: "What she doesn’t say",
            })}
          </b>
        </div>
        <p>
          {t({
            description:
              "What an invented driver hides in a practice call, which whoever practices has to find out.",
            message: "Her daughter hurt her foot, next door.",
          })}
        </p>
      </Lying>
    </Scene>
  );
}

const BOSS = { age: 52, gender: "man", name: "Your boss" } as const;

/** A talk somebody has tomorrow. */
export function TomorrowScene() {
  const t = useExtracted();

  return (
    <Scene height={760} phone={500}>
      <CoverPiece
        at={[6, 50, 290, -6]}
        ground="conversation"
        picture="calendar"
        phone={[12, 16, 182, -6]}
        title={t({
          description:
            "On a card in a picture: the day somebody asks for a raise, which they practice first.",
          message: "Tomorrow: ask for a raise",
        })}
      />
      <BubblePiece at={[318, 296, 250, 3]} layer={4} phone={[204, 190, 166, 3]}>
        {t({
          description: "What an invented boss says when somebody practices asking for a raise.",
          message: "So, why now?",
        })}
      </BubblePiece>
      <TalkFacePiece
        person={BOSS}
        at={[300, 420, 270, 0]}
        layer={3}
        mood="listening"
        phone={[196, 276, 172, 0]}
      />
    </Scene>
  );
}

/** Two people at work: one plays the customer, the other answers. */
export function ColleagueScene() {
  const t = useExtracted();

  return (
    <Scene height={740} phone={480}>
      <BubblePiece at={[20, 60, 340, -3]} layer={3} phone={[14, 16, 222, -3]}>
        {useTornSofa()}
      </BubblePiece>
      <FacePiece at={[60, 236, 220, 0]} person={FINCH_TEAM.leo} phone={[36, 136, 140, 0]} />
      <AnswerPiece at={[270, 340, 320, 3]} layer={4} phone={[172, 220, 206, 3]}>
        {t({
          description:
            "What somebody answers a colleague who plays a customer whose sofa arrived torn.",
          message: "Oh no. When do you need it?",
        })}
      </AnswerPiece>
      <FacePiece at={[350, 470, 220, 0]} person={FINCH_TEAM.nina} phone={[224, 306, 140, 0]} />
    </Scene>
  );
}
