import SwiftUI
import ZoonkSchoolsAPI

/// What the school did with the days a family just said, for the page they said them on.
@MainActor
@Observable
final class TellingAway {
  var said: SaidAway?
}

/// "She won't come tomorrow" or "she comes later", said before anybody has to ask.
struct SayAwayPage: SchoolPage {
  let childID: String
  let name: String
  /// The next one with class.
  let firstDay: String
  /// The school's own day.
  let today: String
  let telling: TellingAway

  static let comingLater = Text(
    "Coming later", tableName: "Family", comment: "A family said their child comes later.")

  var failureScreen: FailureScreen { .children }
  var screen: some View { SayAwaySheet(page: self) }

  static func == (one: Self, other: Self) -> Bool { one.telling === other.telling }
  func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(telling)) }
}

private struct SayAwaySheet: View {
  private static let mostWords = 1000

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss

  let page: SayAwayPage

  @State private var reason = AwayReason.sick
  @State private var days: AwayDays
  @State private var words = ""
  @State private var change = OneChange()

  /// Somebody comes later to one day.
  private var isLater: Bool { reason == .later }

  init(page: SayAwayPage) {
    self.page = page
    let today = PlanDate.date(page.today) ?? .now
    _days = State(
      initialValue: AwayDays(today: today, firstDay: PlanDate.date(page.firstDay) ?? today))
  }

  var body: some View {
    FormSheet(
      title: Text(verbatim: page.name), action: Text("Tell the school", tableName: "Family"),
      isBusy: change.running != nil, problem: problem, send: tell
    ) {
      FlowLayout(spacing: 8) {
        chip(.sick, Text("Sick", tableName: "Family", comment: "Why a child won't be at school."))
        chip(.later, SayAwayPage.comingLater)
        chip(
          .other,
          Text("Something else", tableName: "Family", comment: "Why a child won't be at school."))
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text("Why", tableName: "Family"))

      VStack(alignment: .leading, spacing: 8) {
        DatePicker(
          selection: Binding {
            days.starts
          } set: {
            days.start(on: $0)
          }, in: days.startsWithin,
          displayedComponents: .date
        ) {
          isLater
            ? Text("Day", tableName: "Family", comment: "The day a child comes in late to school.")
            : Text("Starts", tableName: "Family", comment: "The day a child's absence starts.")
        }

        if !isLater {
          Divider()

          DatePicker(
            selection: Binding {
              days.ends
            } set: {
              days.end(on: $0)
            }, in: days.endsWithin,
            displayedComponents: .date
          ) {
            Text("Ends", tableName: "Family", comment: "The day a child's absence ends.")
          }
        }
      }
      .typeStyle(.rowTitle)
      // A calendar day, the same wherever this phone is.
      .environment(\.timeZone, .gmt)

      LineField(
        text: $words, title: Text("Say more", tableName: "Family"), limit: Self.mostWords)
    }
    .onDisappear { change.leave() }
  }

  private var problem: LocalizedStringResource? {
    change.problem.map {
      switch $0.reason {
      case "alreadyAsked":
        LocalizedStringResource(
          "The school asked you about this day. Answer their message.", table: "Family")
      case "alreadyKnown":
        LocalizedStringResource("The school already knows about that day.", table: "Family")
      case "noClasses":
        LocalizedStringResource("There’s no school on those days.", table: "Family")
      default: .notSaved
      }
    }
  }

  private func chip(_ value: AwayReason, _ title: Text) -> some View {
    ToggleChip(isOn: reason == value, kind: .one) {
      reason = value
    } label: {
      title
    }
  }

  private func tell() {
    let (reason, starts, ends) = (
      reason, PlanDate.isoDate(days.starts), PlanDate.isoDate(isLater ? days.starts : days.ends)
    )
    let words = words.trimmingCharacters(in: .whitespacesAndNewlines)

    change.run("away", [reason.rawValue, starts, ends, words]) { key in
      await dependencies.family.sayAway(
        page.childID, reason: reason, starts: starts, ends: ends, words: words, key: key)
    } then: { said in
      page.telling.said = said
      dismiss()
    }
  }
}

extension LocalizedStringResource {
  static var notSaved: LocalizedStringResource {
    LocalizedStringResource("That didn’t save. Try again.", table: "Family")
  }
}

/// A word to one of the child's teachers, in the family's own language.
struct WriteToTeacherPage: SchoolPage {
  let childID: String
  let teacherID: String
  let teacher: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WriteToTeacherSheet(page: self) }
}

private struct WriteToTeacherSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let page: WriteToTeacherPage

  @State private var writing = TalkWriting()

  var body: some View {
    FormSheet(
      title: Text(verbatim: page.teacher), action: Text("Send", tableName: "Family"),
      isBusy: writing.isSending, canSend: writing.canSend,
      problem: writing.problem == nil ? nil : AnswerProblem.notSent.words, send: send
    ) {
      WordsField(
        text: $writing.words, label: Text("Your message", tableName: "Family"),
        limit: TalkWriting.mostWords, lines: 4...8)

      KeptNote()
    }
    .onDisappear { writing.leave() }
  }

  private func send() {
    writing.send { words, key in
      await dependencies.family.write(
        words, to: page.teacherID, about: page.childID, key: key)
    } then: { deliveryID in
      router.open(TalkPage(deliveryID: deliveryID))
    }
  }
}
