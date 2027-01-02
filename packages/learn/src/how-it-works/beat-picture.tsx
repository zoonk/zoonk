import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { AskCard } from "./ask-card";
import { type BeatKey } from "./beats";
import { BrowserTabs } from "./browser-tabs";
import { CertificateCard } from "./certificate-card";
import { DayWall } from "./day-wall";
import { DuelCard } from "./duel-card";
import { LessonsCard } from "./lessons-card";
import { MapCard } from "./map-card";
import { MissedQuestion } from "./missed-question";
import { MockCard } from "./mock-card";
import { OwnWordsCard } from "./own-words-card";
import { PilesDrawing } from "./piles-drawing";
import { ReturnsCard } from "./returns-card";
import { RoadCard } from "./road-card";
import { SituationsCard } from "./situations-card";
import { StoryStage } from "./story-stage";
import { AppFolder, OneApp } from "./study-apps";
import { TalkCard } from "./talk-card";
import { TestedOutCard } from "./tested-out-card";
import { VideoPlayer } from "./video-player";
import { FadingWords, WordCards } from "./word-cards";
import { WordReturnsCard } from "./word-returns-card";
import { WorthList } from "./worth-list";

/** What the pictures say of the learner's own goal; each does without what isn't known yet. */
export type StoryFacts = { firstLesson: string | null; worth: ExamWorth };

type BeatPictureProps = {
  beat: BeatKey;
  buddy: { body: React.ReactNode; face: React.ReactNode; ink: React.ReactNode };
  facts: StoryFacts;
};

const NO_NAMES: readonly string[] = [];
const GOES_ON = 1;
/** The site has a whole field for the folder and our app. */
const APP_LETTERS = { fontSize: "0.67em" };
const FOLDER_LETTERS = { fontSize: "0.69em" };

function getCard({ beat, buddy, facts: { firstLesson, worth } }: BeatPictureProps) {
  switch (beat) {
    case "ask":
      return <AskCard tutor={buddy.face} />;
    case "certificate":
      return <CertificateCard />;
    case "do":
      return <PilesDrawing />;
    case "duel":
      return <DuelCard buddy={buddy.ink} />;
    case "further":
      return <LessonsCard here={GOES_ON} lessons={NO_NAMES} />;
    case "map":
      return <MapCard />;
    case "mock":
      return <MockCard />;
    case "order":
      return <WorthList worth={worth} />;
    case "place":
      return <RoadCard buddy={buddy.body} />;
    case "plus":
      return (
        <div style={APP_LETTERS}>
          <OneApp title="Zoonk" />
        </div>
      );
    case "returns":
      return <ReturnsCard />;
    case "situations":
      return <SituationsCard />;
    case "skip":
      return <TestedOutCard />;
    case "speak":
      return <TalkCard />;
    case "start":
      return <LessonsCard lessons={firstLesson ? [firstLesson] : NO_NAMES} />;
    case "words":
      return <WordReturnsCard />;
    case "yourWay":
      return <OwnWordsCard />;
    default:
      return beat satisfies never;
  }
}

/** The usual way to do the same, where there's one a learner knows by sight. */
const USUAL: Partial<Record<BeatKey, React.ReactNode>> = {
  ask: <MissedQuestion />,
  do: <VideoPlayer covered />,
  plus: (
    <div style={FOLDER_LETTERS}>
      <AppFolder />
    </div>
  ),
  returns: <MissedQuestion />,
  situations: <WordCards />,
  speak: <DayWall />,
  start: <BrowserTabs />,
  words: <FadingWords />,
};

export function BeatPicture({ arrives, ...props }: BeatPictureProps & { arrives: boolean }) {
  return (
    <StoryStage arrives={arrives} low={props.beat === "plus"} usual={USUAL[props.beat]}>
      {getCard(props)}
    </StoryStage>
  );
}
