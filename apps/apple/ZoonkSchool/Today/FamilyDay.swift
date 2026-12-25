import SwiftUI
import ZoonkSchoolsAPI

/// Each child of a family, from every school they go to. Someone who also works at a school finds
/// them under their own day.
struct FamilyDay: View {
  let day: FamilyToday
  let schools: [SchoolHere]
  let isOnly: Bool

  var body: some View {
    if isOnly, !day.hasQuestions {
      AllDone(words: LocalizedStringResource("Nothing to do today", table: "Today"))
    }

    ForEach(day.children, id: \.id) { child in
      let school = schools.first { $0.id == child.schoolId }

      Section {
        ChildHead(child: child, school: school)
          .listBlock()

        ForEach(child.coming.indices, id: \.self) { index in
          let coming = child.coming[index]

          if let name = coming.title
            ?? coming.name.map({
              SchoolSubject.name($0.additionalProperties, in: child.languages)
            })
          {
            ListRow(name) {
              RowSymbol(symbol(of: coming.kind))
            } trailing: {
              DayDetail(words: SchoolDay.coming(coming.day, today: child.today.day))
            }
          }
        }
      }
    }
  }

  private func symbol(of kind: FamilyChild.ComingPayloadPayload.KindPayload) -> String {
    switch kind {
    case .event: "calendar"
    case .test: "checklist"
    case .work: "book"
    case .closed, .unrecognized: "calendar.badge.minus"
    }
  }
}

/// Who, their class, and whether they're at school: at the end of the line, or under the class once
/// large text leaves no room beside a name.
private struct ChildHead: View {
  @Environment(\.stacksContent) private var isStacked

  let child: FamilyChild
  let school: SchoolHere?

  var body: some View {
    let mark = ChildMark(today: child.today, timeZone: school?.timeZone ?? "UTC")

    HStack(alignment: isStacked ? .top : .center, spacing: 14) {
      Face(initials: child.initials, size: 48)

      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: child.name)
          .typeStyle(.section)
          .accessibilityAddTraits(.isHeader)
        HStack(spacing: 8) {
          if let school {
            SchoolCrest(school, size: 18, isNamed: true)
          }
          if let name = child.className {
            Text(verbatim: name)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
        if isStacked { mark }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if !isStacked { mark }
    }
  }
}

/// Whether they're there, as a mark and the time the class said so.
private struct ChildMark: View {
  let today: FamilyChild.TodayPayload
  let timeZone: String

  var body: some View {
    switch today.state {
    case .here:
      let time = today.at.map { SchoolDay.time($0, in: timeZone) }

      Label {
        Text(verbatim: time ?? "")
      } icon: {
        Image(systemName: "checkmark").foregroundStyle(Color(.success))
      }
      .typeStyle(.rowTitle)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          verbatim: [String(localized: "At school", table: "Today"), time].compactMap(\.self)
            .joined(separator: " ")))
    case .away: words(LocalizedStringResource("Not at school", table: "Today"), symbol: "house")
    case .late: words(LocalizedStringResource("Came in late", table: "Today"), symbol: "clock")
    case .noClasses:
      words(
        LocalizedStringResource("No classes today", table: "Today"), symbol: "calendar.badge.minus")
    case .unknown, .unrecognized:
      Image(systemName: "circle.dashed")
        .foregroundStyle(.mutedForeground)
        .accessibilityLabel(Text("Not known yet", tableName: "Today"))
    }
  }

  private func words(_ words: LocalizedStringResource, symbol: String) -> some View {
    Label {
      Text(words)
    } icon: {
      Image(systemName: symbol)
    }
    .typeStyle(.rowTitle)
  }
}
