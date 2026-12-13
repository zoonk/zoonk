import SwiftUI

enum LessonsTab: Hashable {
  case completed
  case saved
}

/// Main's Your lessons: what the learner finished and what they saved, a tab each. One visit for
/// both, so a lesson saved or removed on one tab shows as it is on the other.
struct LessonsScreen: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @State private var tab: LessonsTab
  @State private var keptSaves = KeptRows<SavedLesson>()

  /// Either tab's list beside the Completed tab's filter pane, which the Saved tab keeps empty.
  static let listShare: CGFloat = 0.66

  init(opensOnSaved: Bool) {
    _tab = State(initialValue: opensOnSaved ? .saved : .completed)
  }

  var body: some View {
    Group {
      if let summary = learner.summary.value {
        let goalId = summary.activeGoalID
        let header = LessonsHeader(tab: goalId == nil ? nil : $tab)

        Group {
          if let goalId, tab == .saved {
            SavedLessonsList(goalId: goalId, header: header, kept: $keptSaves)
          } else {
            CompletedLessonsList(
              goalId: goalId,
              today: PlanDate.today(
                in: summary.timeZone.flatMap(TimeZone.init(identifier:)) ?? .current),
              header: header)
          }
        }
        .lessonSaveVisit()
        .forgetsKeptRows($keptSaves)
        .id(goalId)
      } else {
        ProgressView()
          .lonePage()
      }
    }
    .barTitleAfterHero(String(localized: LessonsHeader.title))
  }
}

/// The page's title and its two tabs, first in either tab's list.
struct LessonsHeader: View {
  let tab: Binding<LessonsTab>?

  static let title = LocalizedStringResource(
    "Your lessons", table: "CompletedLessons",
    comment: "Title of the page listing the lessons the learner finished or saved")

  var body: some View {
    PageHeader(Self.title)

    if let tab {
      Picker(selection: tab) {
        Text(
          "Completed", tableName: "CompletedLessons",
          comment: "[lessons-tab] A tab's name on Your lessons: the lessons the learner finished."
        )
        .tag(LessonsTab.completed)

        Text(
          "Saved", tableName: "CompletedLessons",
          comment: "[lessons-tab] A tab's name on Your lessons: the lessons the learner saved."
        )
        .tag(LessonsTab.saved)
      } label: {
        Text(Self.title)
      }
      .pickerStyle(.segmented)
      .layoutCellControl("segmented")
      .listRowSeparator(.hidden)
    }
  }
}
