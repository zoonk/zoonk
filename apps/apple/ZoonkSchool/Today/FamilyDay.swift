import SwiftUI
import ZoonkSchoolsAPI

/// What needs an answer, then each child, from every school they go to. Someone who also works at a
/// school finds them under their own day.
struct FamilyDay: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let day: FamilyToday
  let schools: [SchoolHere]
  /// With one child, all there is about them is right here. Nil under somebody's own day.
  var visit: ChildVisit?

  var body: some View {
    if !day.asksNothing {
      Section {
        ForEach(day.asked, id: \.deliveryId) {
          QuestionCard(question: $0, messages: dependencies.familyMessages)
            .listRowSeparator(.hidden)
            .followsBlock()
            .listBlock()
        }
        ForEach(day.together, id: \.first?.schoolId) {
          MeetingsTogetherCard(meetings: $0, messages: dependencies.familyMessages)
            .listRowSeparator(.hidden)
            .followsBlock()
            .listBlock()
        }
      }
    }

    ForEach(day.children, id: \.id) { child in
      let school = schools.first { $0.id == child.schoolId }
      let isAllHere = visit != nil && day.children.count == 1

      Section {
        Group {
          if isAllHere {
            ChildHeader(child: child, school: school)
          } else {
            Button {
              router.open(ChildPage(childID: child.id))
            } label: {
              ChildHeader(child: child, school: school)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
          }
        }
        .listRowSeparator(.hidden)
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
              let today = child.today.day
              DayDetail(
                words: SchoolDay.test(
                  SchoolDay.near(coming.day, today: today), on: coming.day,
                  opensOn: coming.opensOn, today: today))
            }
          }
        }
      }

      if isAllHere, let visit {
        ChildParts(
          child: child, visit: visit,
          shown: Set((day.questions.map(\.deliveryId)) + day.meetings.map(\.deliveryId)))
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

/// One child, their school, and whether they're there today.
private struct ChildHeader: View {
  let child: FamilyChild
  let school: SchoolHere?

  var body: some View {
    MarkedRow(alignment: .center, stackedSpacing: 8) {
      Face(initials: child.initials, size: 48)
    } content: {
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: child.name)
          .typeStyle(.section)
          .foregroundStyle(Color(.foreground))
          .multilineTextAlignment(.leading)
          .accessibilityAddTraits(.isHeader)
        SchoolLine(school: school, className: child.className)
      }
    } end: {
      ChildMark(today: child.today, timeZone: school?.timeZone ?? "UTC")
        .foregroundStyle(Color(.foreground))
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
    case .notTaken, .unknown, .unrecognized:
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
