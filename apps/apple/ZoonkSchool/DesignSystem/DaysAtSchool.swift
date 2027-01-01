import SwiftUI
import ZoonkSchoolsAPI

typealias StudentDays = ZoonkSchoolsAPI.Components.Schemas.SeeStudentDaysOutput

/// The days of this term a student didn't come or came late, each by its date, on a teacher's page and
/// a family's. Nothing before the first day.
struct DaysAtSchool: View {
  private static let mostShown = 5

  @State private var showsAll = false

  let read: StudentDays
  /// Nil where the page or the sheet says it already.
  var title: Text? = Text(
    "Days away", tableName: "School",
    comment: "Opens the days a student was away or late.")

  var body: some View {
    if read.days.contains(where: { ![.ahead, .notTaken, .unrecognized].contains($0.state) }) {
      Section {
        missed(read)
      } header: {
        if let title { SectionTitle(title) }
      }
    }
  }

  /// The newest first. Somebody who missed many has the rest one press away.
  @ViewBuilder private func missed(_ read: StudentDays) -> some View {
    let days = Array(read.days.filter { $0.state == .away || $0.state == .late }.reversed())
    let shown = showsAll ? days : Array(days.prefix(Self.mostShown))

    if days.isEmpty {
      HStack(spacing: 10) {
        DoneMark()
        Text(
          "Here every day", tableName: "School",
          comment:
            "On a student's page, when they came every day of this term, and on time.")
      }
      .typeStyle(.body)
      .listBlock()
    }

    ForEach(shown, id: \.date) { day in
      AccessibilityStack(alignment: .center, spacing: 12) {
        ArtView(art: .kind(day.state == .away ? .home : .late), side: 36)
        Text(verbatim: PlanDate.text(day.date, today: days[0].date, weekday: true))
          .typeStyle(.rowTitle)
          .frame(maxWidth: .infinity, alignment: .leading)
        Group {
          if day.state == .away {
            Text(
              "Was away", tableName: "School",
              comment: "Beside a day: a student didn't come to school then.")
          } else {
            Text("Came in late", tableName: "School")
          }
        }
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .combine)
    }

    if days.count > shown.count {
      Button {
        showsAll = true
      } label: {
        Text(
          "Show all \(days.count)", tableName: "School",
          comment: "Shows every day a student missed. The variable is how many.")
      }
      .buttonStyle(.ghost.onEdge(.leading))
      .controlSize(.small)
      .listBlock()
    }
  }
}
