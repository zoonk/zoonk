import SwiftUI

extension StudiedWeek {
  /// "3 days this week"; a week with no day yet is only named.
  var title: LocalizedStringResource {
    daysStudied == 0
      ? LocalizedStringResource("This week", table: "Today", comment: "The week's header")
      : LocalizedStringResource(
        "\(daysStudied) days this week", table: "Session",
        comment: "How many days the learner studied this week, beside a ring for each day.")
  }
}

/// Main's `WeekDaysRow`: the learner's week as a row that opens it, the days studied in words and the
/// seven days as small rings at its end.
struct WeekRow<Content: View>: View {
  let week: StudiedWeek
  @Binding var isOpen: Bool
  var onDismiss: (() -> Void)?
  @ViewBuilder let content: Content

  var body: some View {
    SheetRow(title: Text(week.title), isOpen: $isOpen, onDismiss: onDismiss, valuePart: .glyphs) {
      RowSymbol("calendar.badge.checkmark")
    } trailing: {
      WeekKeyRings(week: week)
        // Seven rings fit beside the mark and the words only while they stop growing at the largest
        // text sizes; they're drawings, so they stay legible.
        .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    } content: {
      content
    }
  }
}

private struct WeekKeyRings: View {
  let week: StudiedWeek

  @ScaledMetric(relativeTo: .body) private var ringSize = 14.0

  var body: some View {
    HStack(spacing: 6) {
      ForEach(week.days, id: \.date) { day in
        let isToday = day.date == week.today

        VStack(spacing: 3) {
          Text(PlanDate.weekdayLetter(day.date))
            .typeStyle(.small.weight(isToday ? .bold : .regular).monospaced())
            .foregroundStyle(isToday ? Color(.foreground) : .mutedForeground)
          StudiedDayRing(studied: day.studied, isToday: isToday, size: ringSize, isKey: true)
        }
        .overlay(alignment: .bottom) {
          if isToday {
            Circle()
              .fill(Color(.foreground))
              .frame(width: 3, height: 3)
              .offset(y: 6)
          }
        }
      }
    }
    .padding(.bottom, 7)
    .accessibilityHidden(true)
  }
}

/// Main's `StageWeek`: the week across a story's screen, today's ring the large filled one, landing
/// once. With `remindsTomorrow`, tomorrow's ring holds a bell.
struct StageWeek: View {
  let week: StudiedWeek
  var remindsTomorrow = false

  private let todaySize: CGFloat = 56

  var body: some View {
    ViewThatFits(in: .horizontal) {
      rings(daySize: 36)
      rings(daySize: 26)
    }
    .frame(maxWidth: 480)
    .padding(.bottom, 16)
    .dynamicTypeSize(...DynamicTypeSize.accessibility1)
  }

  /// The same room between every two rings, so today's halo touches neither neighbor.
  private func rings(daySize: CGFloat) -> some View {
    HStack(spacing: 0) {
      ForEach(Array(week.days.enumerated()), id: \.element.date) { index, day in
        let isToday = day.date == week.today

        if index > 0 {
          Spacer(minLength: 10)
        }

        VStack(spacing: 12) {
          ring(day, isToday: isToday, size: daySize)
            .frame(height: todaySize)

          Text(PlanDate.weekdayLetter(day.date))
            .typeStyle(.small.weight(isToday ? .bold : .regular).monospaced())
            .foregroundStyle(isToday ? Color(.foreground) : .mutedForeground)
        }
        .fixedSize()
      }
    }
  }

  @ViewBuilder
  private func ring(_ day: StudiedWeek.Day, isToday: Bool, size: CGFloat) -> some View {
    if isToday, day.studied {
      Image(systemName: "checkmark")
        .font(.system(size: 26, weight: .semibold))
        .foregroundStyle(Color(.systemBackground))
        .frame(width: todaySize, height: todaySize)
        .background(.success, in: .circle)
        .background {
          Circle().fill(Color.success.opacity(0.18)).padding(-7)
        }
        .settles(delay: .beat, from: 0.6)
    } else if remindsTomorrow, day == week.tomorrow {
      GoalRing(share: 1, size: size, isQuiet: true) {
        Image(systemName: "bell")
          .font(.system(size: size * 0.42, weight: .medium))
          .foregroundStyle(.successText)
      }
    } else {
      StudiedDayRing(studied: day.studied, isToday: isToday, size: size)
    }
  }
}
