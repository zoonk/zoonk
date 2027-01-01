import { type ExamWorth } from "@zoonk/core/exams/exam-worth-contract";
import { type BeatKey } from "./beats";
import { BrowserTabs } from "./browser-tabs";
import { DayWall } from "./day-wall";
import { LessonsCard } from "./lessons-card";
import { MissedQuestion } from "./missed-question";
import { PilesDrawing } from "./piles-drawing";
import { ReturnsCard } from "./returns-card";
import { RoadCard } from "./road-card";
import { SituationsCard } from "./situations-card";
import { StoryStage } from "./story-stage";
import { SubjectPile } from "./subject-pile";
import { TalkCard } from "./talk-card";
import { VideoPlayer } from "./video-player";
import { WeekAway } from "./week-away";
import { FadingWords, WordCards } from "./word-cards";
import { WordReturnsCard } from "./word-returns-card";
import { WorthList, listShownWorth } from "./worth-list";

/** What the pictures say of the learner's own goal; each does without what isn't known yet. */
export type StoryFacts = {
  firstLesson: string | null;
  /** An exam's subjects in its notice's order, and what they count. */
  subjects: readonly string[];
  worth: ExamWorth;
};

/** How a moment of studying usually goes, and once it's `turned`, how it goes here. */
export function BeatPicture({
  beat,
  buddy,
  facts: { firstLesson, subjects, worth },
  turned,
}: {
  beat: BeatKey;
  buddy: { asleep: React.ReactNode; awake: React.ReactNode };
  facts: StoryFacts;
  turned: boolean;
}) {
  switch (beat) {
    case "do":
      return (
        <StoryStage card={turned && <PilesDrawing />}>
          <VideoPlayer covered={turned} />
        </StoryStage>
      );
    case "order":
      return (
        <StoryStage becomes card={turned && <WorthList worth={worth} />}>
          <SubjectPile
            sorted={turned ? listShownWorth(worth).map(({ name }) => name) : []}
            subjects={worth.length > 0 ? subjects : []}
          />
        </StoryStage>
      );
    case "place":
      return (
        <StoryStage becomes card={turned && <RoadCard buddy={buddy.awake} />}>
          <WeekAway buddy={buddy.asleep} over={turned} />
        </StoryStage>
      );
    case "returns":
      return (
        <StoryStage card={turned && <ReturnsCard />}>
          <MissedQuestion />
        </StoryStage>
      );
    case "situations":
      return (
        <StoryStage card={turned && <SituationsCard />}>
          <WordCards />
        </StoryStage>
      );
    case "speak":
      return (
        <StoryStage card={turned && <TalkCard />}>
          <DayWall />
        </StoryStage>
      );
    case "start":
      return (
        <StoryStage card={turned && <LessonsCard lessons={firstLesson ? [firstLesson] : []} />}>
          <BrowserTabs />
        </StoryStage>
      );
    case "words":
      return (
        <StoryStage card={turned && <WordReturnsCard />}>
          <FadingWords />
        </StoryStage>
      );
    default:
      return beat satisfies never;
  }
}
