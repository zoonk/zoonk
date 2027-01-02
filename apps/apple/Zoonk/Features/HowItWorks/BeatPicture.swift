import SwiftUI

/// What the pictures say of the learner's own goal; each does without what isn't known yet.
struct PlanStoryFacts: Equatable {
  let firstLesson: String?
  /// What an exam's subjects count.
  var worth: [ExamPage.SubjectWorth] = []
}

/// Main's `BeatPicture`: what a plan comes with, over the usual way to do the same where there's one
/// a learner knows by sight.
struct BeatPicture: View {
  let beat: PlanBeat
  let facts: PlanStoryFacts

  var body: some View {
    switch beat {
    case .ask:
      BeatStage {
        AskCard()
      } usual: {
        MissedQuestion()
      }
    case .certificate: BeatStage { CertificateCard() }
    case .doing:
      BeatStage {
        PilesCard()
      } usual: {
        VideoPlayer()
      }
    case .duel: BeatStage { DuelCard() }
    case .further: BeatStage { LessonLinesCard(here: 1) }
    case .map: BeatStage { MapCard() }
    case .mock: BeatStage { MockCard() }
    case .order: BeatStage { WorthList(worth: facts.worth).lineLimit(1) }
    case .place: BeatStage { RoadCard() }
    case .plus:
      BeatStage(cardTop: 11.6) {
        OneAppCard()
      } usual: {
        AppFolder()
      }
    case .returns:
      BeatStage {
        ReturnsCard()
      } usual: {
        MissedQuestion()
      }
    case .situations:
      BeatStage {
        SituationsCard()
      } usual: {
        WordCards()
      }
    case .skip: BeatStage { TestedOutCard() }
    case .speak:
      BeatStage {
        TalkCard()
      } usual: {
        DayWall()
      }
    case .start:
      BeatStage {
        LessonLinesCard(here: 0, title: facts.firstLesson)
      } usual: {
        BrowserTabs()
      }
    case .words:
      BeatStage {
        WordReturnsCard()
      } usual: {
        FadingWords()
      }
    case .yourWay: BeatStage { OwnWordsCard() }
    }
  }
}
