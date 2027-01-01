import SwiftUI

/// What the pictures say of the learner's own goal; each does without what isn't known yet.
struct PlanStoryFacts: Equatable {
  let firstLesson: String?
  /// An exam's subjects in its notice's order, and what they count.
  var subjects: [String] = []
  var worth: [ExamPage.SubjectWorth] = []
}

/// Main's `BeatPicture`: how a moment of studying usually goes, and how it goes here over it.
struct BeatPicture: View {
  let beat: PlanBeat
  let facts: PlanStoryFacts
  let isTurned: Bool

  var body: some View {
    switch beat {
    case .doing:
      BeatStage(isTurned: isTurned) {
        VideoPlayer(isCovered: isTurned)
      } card: {
        PilesCard()
      }
    case .order:
      BeatStage(isTurned: isTurned, becomes: true) {
        SubjectPile(
          subjects: facts.subjects,
          sorted: isTurned ? WorthList.shown(facts.worth).map(\.name) : [])
      } card: {
        WorthList(worth: facts.worth)
          .lineLimit(1)
      }
    case .place:
      BeatStage(isTurned: isTurned, becomes: true) {
        WeekAway(isTurned: isTurned)
      } card: {
        RoadCard()
      }
    case .returns:
      BeatStage(isTurned: isTurned) {
        MissedQuestion()
      } card: {
        ReturnsCard()
      }
    case .situations:
      BeatStage(isTurned: isTurned) {
        WordCards()
      } card: {
        SituationsCard()
      }
    case .speak:
      BeatStage(isTurned: isTurned) {
        DayWall()
      } card: {
        TalkCard()
      }
    case .start:
      BeatStage(isTurned: isTurned) {
        BrowserTabs()
      } card: {
        FirstLessonCard(title: facts.firstLesson)
      }
    case .words:
      BeatStage(isTurned: isTurned) {
        FadingWords()
      } card: {
        WordReturnsCard()
      }
    }
  }
}
