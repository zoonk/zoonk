import SwiftUI
import ZoonkSchoolsAPI

/// A student's Today: one thing to do, what's due, and nothing about what they owe.
struct StudentDay: View {
  let day: StudentToday

  private var first: StudentItem? { day.top?.value1 ?? day.next.first }

  /// Someone who was away starts there, and the class's lesson waits its turn. A test that's open
  /// closes, so it comes first.
  private var isAwayFirst: Bool {
    day.catchUp != nil && !day.isInClass && first?.kind != .test
  }

  var body: some View {
    if let first, !isAwayFirst { card(first) }

    if let away = day.catchUp {
      TopCard {
        Text("While you were away", tableName: "Today")
          .typeStyle(.section)
        DayDetail(words: away.map { PlanDate.weekdayName($0.day) }.joined(separator: ", "))
      }
    }

    if first == nil, day.catchUp == nil {
      AllDone(words: LocalizedStringResource("All done", table: "Today"))
    }

    section(
      LocalizedStringResource("To do", table: "Today"),
      (isAwayFirst ? [first].compactMap(\.self) : []) + day.due)
    section(
      LocalizedStringResource("From your teacher", table: "Today"), day.replies, isLetter: true)
    section(LocalizedStringResource("Tests", table: "Today"), day.tests)
    section(
      LocalizedStringResource("Next lessons", table: "Today"),
      day.top == nil ? Array(day.next.dropFirst()) : day.next)
  }

  private func card(_ item: StudentItem) -> some View {
    TopCard {
      SubjectLabel(
        subject: SchoolSubject.color(of: item.subject.key),
        words: Text(
          verbatim: SchoolSubject.name(item.subject.name.additionalProperties, in: day.languages)))
      Text(verbatim: item.title)
        .typeStyle(.section)
      if let minutes = item.minutes {
        DayDetail(words: PlanDate.exactDuration(seconds: Int(minutes * 60)))
      }
    }
  }

  @ViewBuilder
  private func section(
    _ title: LocalizedStringResource, _ items: [StudentItem], isLetter: Bool = false
  ) -> some View {
    if !items.isEmpty {
      Section {
        ForEach(items, id: \.key) { item in
          ListRow(item.title, valuePart: .declared) {
            if isLetter {
              RowSymbol("envelope")
            } else {
              SubjectGlyph(subject: SchoolSubject.color(of: item.subject.key))
            }
          } trailing: {
            HStack(spacing: 8) {
              // The teacher wrote about it and would like another try.
              if item.hasWords, !isLetter {
                Image(systemName: "envelope")
                  .accessibilityLabel(Text("From your teacher", tableName: "Today"))
              }
              if let end = end(of: item) { DayDetail(words: end) }
            }
          }
        }
      } header: {
        SectionTitle(Text(title))
      }
    }
  }

  /// A day that passed isn't shown: something late is simply next.
  private func end(of item: StudentItem) -> String? {
    if item.isAgain { return String(localized: "Try again", table: "Today") }
    if item.isMissed { return String(localized: "With your teacher", table: "Today") }
    return item.dueOn.flatMap { $0 >= day.today ? SchoolDay.coming($0, today: day.today) : nil }
  }
}
