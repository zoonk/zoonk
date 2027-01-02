import SwiftUI
import ZoonkSchoolsAPI

/// The one thing that needs an answer, then each child, from every school they go to. A parent with
/// one child has that child's own pages right here, and somebody who also works at a school finds them
/// under their day.
struct FamilyDay: View {
  let day: FamilyToday
  let schools: [SchoolHere]
  let answers: FamilyAnswers
  /// They don't work at a school too.
  var isOnly = false

  @Environment(SchoolRouter.self) private var router

  private var asksSomething: Bool { !answers.questions.isEmpty || !day.meetings.isEmpty }

  var body: some View {
    Section {
      if asksSomething {
        FamilyQuestions(day: day, schools: schools, answers: answers)
          .listRowSeparator(.hidden)
          .listBlock()
      }

      if isOnly, day.children.count == 1, let child = day.children.first {
        VStack(alignment: .leading, spacing: 24) {
          ChildHead(child: child, timeZone: zone(of: child))
          ChildDoors(child: child, isOnToday: true)
        }
        .padding(.top, asksSomething ? 0 : 16)
        .followsBlock()
        .listRowSeparator(.hidden)
        .listBlock()
      } else {
        let isSeveral = Set(day.children.map(\.schoolId)).count > 1

        LazyVGrid(columns: [GridItem(.adaptive(minimum: 300), spacing: 12)], spacing: 12) {
          ForEach(day.children, id: \.id) { child in
            Button {
              router.open(ChildPage(childID: child.id))
            } label: {
              ChildCard(
                child: child, timeZone: zone(of: child),
                school: isSeveral ? schools.first { $0.id == child.schoolId } : nil)
            }
            .buttonStyle(.press)
            .accessibilityElement(children: .combine)
          }
        }
        .padding(.top, asksSomething ? 0 : 16)
        .followsBlock()
        .listRowSeparator(.hidden)
        .listBlock()
      }
    }
  }

  private func zone(of child: FamilyChild) -> String {
    schools.first { $0.id == child.schoolId }?.timeZone ?? "UTC"
  }
}

/// Where a phone's thumb is: that somebody won't come, or comes later. Nothing once no child has a day
/// left with classes.
struct FamilyAwayButton: View {
  @Environment(SchoolRouter.self) private var router

  let children: [FamilyChild]

  var body: some View {
    let coming = children.filter { $0.nextClassDay != nil }

    if let first = coming.first {
      Button {
        if coming.count > 1 {
          router.open(WhoIsAwayPage())
        } else {
          router.open(WhyAwayPage(childID: first.id))
        }
      } label: {
        if coming.count > 1 {
          Text(
            "Say who’s away or late", tableName: "Family",
            comment:
              "[button] A parent with several children says that one won't come to school, or comes later."
          )
        } else {
          Text(
            "Say \(first.name) is away or late", tableName: "Family",
            comment:
              "[button] A parent tells the school that their child, %@, won't come or comes later."
          )
        }
      }
      .buttonStyle(.outline)
    }
  }
}

extension FamilyChild {
  var face: FacePerson { FacePerson(id: id, initials: initials) }
}

private struct ChildCard: View {
  let child: FamilyChild
  let timeZone: String
  let school: SchoolHere?

  var body: some View {
    MarkedRow(alignment: .center, stackedSpacing: 12) {
      PersonFace(person: child.face, size: 64)
    } content: {
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: child.name)
          .typeStyle(.section)
          .foregroundStyle(Color(.foreground))
        TodayLine(today: child.today, timeZone: timeZone)
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    } end: {
      HStack(spacing: 16) {
        if let school { SchoolCrest(school, size: 24, isNamed: true) }
        Image(systemName: "chevron.forward")
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
    }
    .padding(16)
    .frame(maxHeight: .infinity)
    .background(Color.muted.opacity(0.7), in: .rect(cornerRadius: Radius.xl, style: .continuous))
  }
}

/// Who a family's page is about, and whether they're at school.
struct ChildHead: View {
  let child: FamilyChild
  let timeZone: String

  var body: some View {
    AccessibilityStack(spacing: 16, stackedSpacing: 12) {
      PersonFace(person: child.face, size: 64)
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: child.name)
          .typeStyle(.pageTitle)
          .heroTitle()
          .fixedSize(horizontal: false, vertical: true)
          .accessibilityAddTraits(.isHeader)
        TodayLine(today: child.today, timeZone: timeZone)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// Whether a child is at school, as a class said it, with its time: never when they came in, which
/// nobody wrote down. Nothing until a class has said something.
struct TodayLine: View {
  let today: FamilyChild.TodayPayload
  let timeZone: String

  private var time: String { today.at.map { SchoolDay.time($0, in: timeZone) } ?? "" }

  var body: some View {
    switch today.state {
    case .here: line(here) { DoneMark() }
    case .late:
      line(
        today.isOver
          ? here
          : LocalizedStringResource(
            "Came late, here at \(time)", table: "Family",
            comment: "To a parent: their child came to a class after it began.")
      ) { Image(systemName: "clock") }
    case .away:
      line(
        today.isOver
          ? LocalizedStringResource(
            "Was away today", table: "Family",
            comment:
              "To a parent in the evening, about a child no class had in the room that day.")
          : LocalizedStringResource(
            "Away at \(time)", table: "Family",
            comment: "To a parent: a class didn't have their child in the room at that time.")
      ) { Image(systemName: "house") }
    case .noClasses:
      line(LocalizedStringResource("No classes today", table: "Today")) {
        Image(systemName: "calendar.badge.minus")
      }
    case .notTaken:
      line(
        LocalizedStringResource(
          "No attendance yet", table: "Today",
          comment: "Classes whose attendance nobody took yet.")
      ) { Image(systemName: "circle.dashed") }
    case .unknown, .unrecognized: EmptyView()
    }
  }

  private var here: LocalizedStringResource {
    today.isOver
      ? LocalizedStringResource(
        "Was at school today", table: "Family",
        comment: "To a parent in the evening, about a child a class had in the room that day.")
      : LocalizedStringResource(
        "Here at \(time)", table: "Family",
        comment: "To a parent: a class had their child in the room at that time.")
  }

  private func line(_ words: LocalizedStringResource, @ViewBuilder mark: () -> some View)
    -> some View
  {
    HStack(alignment: .firstTextBaseline, spacing: 6) {
      mark().accessibilityHidden(true)
      Text(words).wholeWords(String(localized: words), in: .body)
    }
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
  }
}
