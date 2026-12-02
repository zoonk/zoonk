import SwiftUI

/// Where the learner stands against the plan; `first` is the plan's first day.
enum Standing: Equatable {
  case ahead
  case behind
  case first
  case onTrack
}

/// Main's `StandingMark`: where the learner stands, as a row's mark, amber when behind.
struct StandingMark: View {
  let standing: Standing

  var body: some View {
    Image(systemName: symbol)
      .foregroundStyle(
        standing == .behind ? AnyShapeStyle(.warningText) : AnyShapeStyle(.mutedForeground)
      )
      .accessibilityHidden(true)
  }

  private var symbol: String {
    switch standing {
    case .ahead, .onTrack: "calendar.badge.checkmark"
    case .behind: "calendar.badge.clock"
    case .first: "flag"
    }
  }
}

/// Main's `StandingRings`: a week as seven small rings at a row's end, a studied day full, today as
/// far as its list is done with a dot under it, a missed day dashed, a day outside the plan a dash.
/// `markedDate` is a day that holds something of its own, such as the week's Trickster: a dot in its
/// ring. VoiceOver hears the days studied.
struct StandingRings: View {
  let days: [StudyWeek.Day]
  /// The learner's calendar day, `YYYY-MM-DD`.
  let localDate: String
  var markedDate: String?

  @ScaledMetric(relativeTo: .body) private var ringSize = 14.0

  var body: some View {
    HStack(spacing: 6) {
      ForEach(days, id: \.date) { day in
        WeekDayRing(day: day, localDate: localDate, size: ringSize, isKey: true) {
          if day.date == markedDate {
            Circle()
              .fill(Color(.kindMock))
              .frame(width: 4, height: 4)
          }
        }
        .overlay(alignment: .bottom) {
          if day.isToday {
            Circle()
              .fill(Color(.foreground))
              .frame(width: 3, height: 3)
              .offset(y: 6)
          }
        }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "\(days.count(where: \.studied)) days studied this week", tableName: "Today",
        comment: "Spoken for the week's rings at the end of Today's standing row"))
  }
}

/// Main's `StandingRow`: where the learner stands as one row that opens the week, its mark, the
/// standing in a word or two ("Up to date", "Behind", "Day 1") and the week's rings at its end.
struct StandingRow<Content: View>: View {
  let standing: Standing
  let title: String
  let days: [StudyWeek.Day]
  let localDate: String
  var markedDate: String?
  @Binding var isOpen: Bool
  var onDismiss: (() -> Void)?
  @ViewBuilder let content: Content

  var body: some View {
    SheetRow(title: Text(title), isOpen: $isOpen, onDismiss: onDismiss) {
      StandingMark(standing: standing)
    } trailing: {
      StandingRings(days: days, localDate: localDate, markedDate: markedDate)
    } content: {
      content
    }
  }
}
