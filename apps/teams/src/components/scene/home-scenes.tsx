import { useLawTitle } from "@/components/laws/law-titles";
import { getShownLaw } from "@/lib/laws";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Scene } from "@zoonk/ui/components/poster";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DocumentPage } from "../look/document-page";
import { READY_LOOKS } from "../look/face/ready-looks";
import { MonthFlag, MonthRoad, MonthStop } from "../look/month-road";
import { CoverPiece } from "./cover-piece";
import { FacesPiece } from "./face-piece";
import { FINCH_TEAM } from "./finch-team";
import { LawFourCard } from "./law-four-card";
import { Lying } from "./lying";
import { TeamFace } from "./scene-face";
import { AnswerPiece, BubblePiece, TalkFacePiece } from "./talk-pieces";

const DIANE = {
  look: READY_LOOKS["sofa-arrived-torn"],
  person: { age: 58, gender: "woman", name: "Diane Foster" },
} as const;

/** The color the made-up company chose. */
const FINCH_GROUND = { company: "#1f6b52" } as const;

/** A day of the made-up company's, in no year anybody reads. */
const LAST_DAY = "2027-01-07";

function useTornSofa(): string {
  const t = useExtracted();

  return t({
    description:
      "What an AI customer says first, in a practice call: a shop's driver delivered a sofa that's torn.",
    message: "Your driver just left me a sofa with a ripped corner.",
  });
}

/** Around the box: courses on one side, and on the other somebody waiting to be answered. */
export function HeroScene() {
  const t = useExtracted();
  const locale = useAppLocale();
  const titleOf = useLawTitle();
  const law = getShownLaw(locale);
  const { elena, leo, maya, nina } = FINCH_TEAM;

  return (
    <Scene height={960} phone={380} width={1440}>
      <CoverPiece
        at={[-34, 130, 290, -8]}
        picture="bar chart"
        phone={[-34, 34, 172, -8]}
        title={t("Excel for everyday work")}
      />
      <CoverPiece
        at={[-14, 480, 270, 6]}
        ground="neutral"
        layer={3}
        picture="balance scale"
        phone={[72, 196, 160, 5]}
        title={titleOf(law.id, law.name)}
      >
        <PeopleMeter className="teams-meter" done={5} total={8} underWay={1} />
      </CoverPiece>
      <BubblePiece at={[1146, 124, 290, 3]} layer={4} phone={[176, 8, 200, 3]}>
        {useTornSofa()}
      </BubblePiece>
      <TalkFacePiece
        {...DIANE}
        at={[1180, 292, 220, 0]}
        mood="annoyed"
        phone={[236, 122, 136, 0]}
      />
      <FacesPiece
        at={[1130, 640, 300, -5]}
        layer={3}
        people={[maya, leo, nina, elena]}
        phone={[214, 300, 168, -4]}
      />
    </Scene>
  );
}

/** What a law asks, with how far a team is before its day. */
export function LawScene() {
  const locale = useAppLocale();
  const titleOf = useLawTitle();
  const law = getShownLaw(locale);

  return (
    <div className="teams-law-scene">
      <LawFourCard card={law} title={titleOf(law.id, law.name)} />
      <div className="st-card">
        <b>{formatIsoDate({ isoDate: LAST_DAY, locale, today: LAST_DAY })}</b>
        <PeopleMeter className="teams-meter" done={5} total={8} underWay={1} />
      </div>
    </div>
  );
}

/** One call in three lines, told by her face. */
export function CallScene() {
  const t = useExtracted();

  return (
    <Scene height={900} phone={640}>
      <BubblePiece at={[20, 70, 350, -3]} layer={3} phone={[16, 16, 232, -3]}>
        {useTornSofa()}
      </BubblePiece>
      <TalkFacePiece {...DIANE} at={[40, 250, 190, 0]} mood="annoyed" phone={[24, 140, 120, 0]} />
      <AnswerPiece at={[250, 360, 340, 2]} layer={3} phone={[158, 216, 220, 2]}>
        {t({
          description:
            "In a practice call, what somebody in a shop answers an AI customer whose sofa arrived torn.",
          message: "I can bring you another one on Friday, for free.",
        })}
      </AnswerPiece>
      <BubblePiece at={[110, 510, 290, -2]} layer={3} phone={[66, 322, 190, -2]}>
        {t({
          description:
            "In a practice call, what an AI customer says once her problem is solved: another sofa comes on Friday.",
          message: "Friday works. Thank you.",
        })}
      </BubblePiece>
      <TalkFacePiece {...DIANE} at={[130, 640, 260, 0]} mood="warm" phone={[84, 420, 180, 0]} />
    </Scene>
  );
}

/** A page somebody has already, and the course that came out of it. */
export function FileScene() {
  const t = useExtracted();

  return (
    <Scene height={800} phone={560}>
      <Lying at={[30, 70, 320, -6]} className="teams-page" phone={[18, 20, 216, -6]}>
        <DocumentPage page={4} />
      </Lying>
      <CoverPiece
        at={[240, 330, 350, 5]}
        ground={FINCH_GROUND}
        layer={3}
        picture="receipt"
        phone={[142, 226, 232, 5]}
        title={t({
          description:
            "A made-up company's course in a picture: what a shop does when somebody wants their money back later than it promises.",
          message: "Refunds after 30 days",
        })}
      />
    </Scene>
  );
}

/** Somebody's first month, from one side of the poster to the other. */
export function MonthScene() {
  const t = useExtracted();
  const { leo, nina } = FINCH_TEAM;

  return (
    <div className="st-card teams-month">
      <MonthRoad>
        <MonthStop
          picture={getSticker("key")}
          state="done"
          title={t({
            description: "The first thing a new person does at a made-up company.",
            message: "Get your keys",
          })}
        />
        <MonthStop
          art={<TeamFace person={nina} size="72%" />}
          state="done"
          title={t({
            description:
              "Somebody a new person meets in their first week at a made-up company. Nina is a colleague.",
            message: "Coffee with Nina",
          })}
        />
        <MonthStop
          picture={getSticker("headphones")}
          state="next"
          title={t({
            description: "A course for a new person in a made-up company's support team.",
            message: "How we answer customers",
          })}
        />
        <MonthStop
          picture={getSticker("telephone")}
          title={t({
            description: "A practice call for a new person at a made-up company.",
            message: "Your first practice call",
          })}
        />
        <MonthStop
          art={<TeamFace person={leo} size="72%" />}
          title={t({
            description:
              "Somebody a new person meets in their first month at a made-up company. Leo leads the team.",
            message: "Talk with Leo",
          })}
        />
        <MonthFlag
          title={t({
            description: "Where the road of a new person's first month ends.",
            message: "Your first month",
          })}
        />
      </MonthRoad>
    </div>
  );
}

/** What a company sees, and beside it what it never does. */
export function SeenScene() {
  const t = useExtracted();
  const { carla, daniel, elena, hugo, leo, maya, nina, ruth } = FINCH_TEAM;
  const done = [maya, leo, nina, ruth, carla];

  return (
    <Scene height={820} phone={590}>
      <Lying at={[0, 70, 440, -3]} className="teams-wall" phone={[14, 20, 300, -3]}>
        <ul>
          {[maya, leo, nina, elena, ruth, carla, daniel, hugo].map((person) => (
            <li key={person.name}>
              <TeamFace
                person={person}
                size="19cqw"
                state={done.some(({ name }) => name === person.name) ? "done" : undefined}
              />
            </li>
          ))}
        </ul>
      </Lying>
      <Lying at={[230, 380, 350, 4]} className="teams-wrong" layer={3} phone={[126, 262, 244, 4]}>
        <div>
          <TeamFace person={nina} size="17cqw" />
          <b>
            {t({
              description: "Over a wrong answer in a picture: nobody at her company sees it.",
              message: "Only Nina sees this",
            })}
          </b>
        </div>
        <p>
          <XIcon aria-hidden="true" />
          {t({
            description: "A wrong answer somebody gave in a course on refunds, in a picture.",
            message: "After 30 days, we always say no.",
          })}
        </p>
      </Lying>
    </Scene>
  );
}
