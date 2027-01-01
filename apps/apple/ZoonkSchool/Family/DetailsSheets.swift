import SwiftUI
import ZoonkSchoolsAPI

/// Who an adult is to a child. A word the school wrote itself stays as it is.
enum Relation {
  static let all = [
    "mother", "father", "grandmother", "grandfather", "aunt", "uncle", "guardian",
  ]

  static func name(_ relation: String) -> String {
    switch relation {
    case "aunt": String(localized: "Aunt", table: "Family")
    case "father": String(localized: "Father", table: "Family")
    case "grandfather": String(localized: "Grandfather", table: "Family")
    case "grandmother": String(localized: "Grandmother", table: "Family")
    case "guardian":
      String(
        localized: "Guardian", table: "Family", comment: "An adult who answers for a child.")
    case "mother": String(localized: "Mother", table: "Family")
    case "uncle": String(localized: "Uncle", table: "Family")
    default: relation
    }
  }
}

/// A new phone or address: typed, then proved with the code that arrives there.
struct AddContactPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { AddContactSheet(childID: childID) }
}

private struct AddContactSheet: View {
  private static let longestAddress = 200

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss

  let childID: String

  @State private var address = ""
  @State private var code = ""
  /// Where the code went, partly hidden.
  @State private var sentTo: String?
  @State private var change = OneChange()

  private var typed: String { address.trimmingCharacters(in: .whitespacesAndNewlines) }
  /// Six digits go by themselves, so nothing there asks to be pressed.
  private var isTypingCode: Bool { sentTo != nil && codeProblem?.takesAnother != false }

  private var codeProblem: EnterProblem? {
    change.problem.map {
      switch $0.reason {
      case "gone": .gone
      case "tooMany": .tooMany
      case "wrong": .wrong
      default: .failed
      }
    }
  }

  private var action: Text? {
    if isTypingCode { return nil }

    return sentTo == nil
      ? Text("Send me a code", tableName: "Enter") : Text("Send a new code", tableName: "Enter")
  }

  var body: some View {
    FormSheet(
      title: sentTo == nil
        ? Text("Add a way to reach you", tableName: "Family")
        : Text("Type your code", tableName: "Enter"),
      action: action, isBusy: change.running == "code",
      canSend: !typed.isEmpty && change.running == nil,
      problem: isTypingCode ? nil : change.problem.map(words), send: ask
    ) {
      if let sentTo {
        Text("Type the code we sent to \(sentTo)", tableName: "Enter")
          .typeStyle(.body)
          .fixedSize(horizontal: false, vertical: true)

        if isTypingCode {
          CodeEntry(
            code: $code, label: LocalizedStringResource("Your code", table: "Enter"),
            problem: codeProblem, problemWords: change.problem.map(words),
            isBusy: change.running != nil, onFull: prove, sendAgain: ask)
        }
      } else {
        LineField(
          text: $address, title: Text("Email or phone", tableName: "Family"),
          limit: Self.longestAddress, startsHere: true, capitalization: .never,
          keyboard: .emailAddress, content: .emailAddress)
      }
    }
    .onDisappear { change.leave() }
    .onChange(of: code) { if !code.isEmpty { change.forgetProblem() } }
  }

  private func ask() {
    change.run("code", typed) { _ in
      await dependencies.family.askNewContact(typed, for: childID)
    } then: {
      sentTo = $0
    }
  }

  private func prove(_ whole: String) {
    // Empty boxes, so the next try starts by typing.
    code = ""

    change.run("prove", [typed, whole]) { _ in
      await dependencies.family.proveNewContact(typed, code: whole, for: childID)
    } then: { _ in
      dismiss()
    }
  }

  private func words(_ problem: ChangeProblem) -> LocalizedStringResource {
    switch problem.reason {
    case "cantReach":
      LocalizedStringResource(
        "We can’t send a code there yet. Ask the school’s office to add it.", table: "Family")
    case "unreadable":
      LocalizedStringResource(
        "Write an email address, or a phone with its area code.", table: "Enter")
    case "studentEmail":
      LocalizedStringResource("That’s your child’s own email. Write yours.", table: "Family")
    case "tellingThem": .tellingThem
    case "gone": EnterProblem.gone.words
    case "tooMany": EnterProblem.tooMany.words
    case "wrong": EnterProblem.wrong.words
    default: EnterProblem.failed.words
    }
  }
}

/// Someone the office says yes to first.
struct AddAdultPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { AddAdultSheet(childID: childID) }
}

private struct AddAdultSheet: View {
  private static let longestName = 100

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss

  let childID: String

  @State private var givenName = ""
  @State private var familyName = ""
  @State private var relation = "grandmother"
  @State private var asking = OneChange()

  var body: some View {
    FormSheet(
      title: Text("Someone else who can pick them up", tableName: "Family"),
      action: Text("Ask the office", tableName: "Family"), isBusy: asking.running != nil,
      canSend: !trimmed(givenName).isEmpty,
      problem: asking.problem.map {
        $0.reason == "tooMany" ? .officeStillAnswers : .notSaved
      }, send: ask
    ) {
      LineField(
        text: $givenName, title: Text("First name", tableName: "Family"),
        limit: Self.longestName, startsHere: true, capitalization: .words)
      LineField(
        text: $familyName, title: Text("Last name", tableName: "Family"),
        limit: Self.longestName, capitalization: .words)
      SettingPicker(
        title: Text("Who they are to the child", tableName: "Family"),
        systemImage: "person.2", selection: $relation,
        shown: Text(verbatim: Relation.name(relation))
      ) {
        ForEach(Relation.all, id: \.self) { Text(verbatim: Relation.name($0)).tag($0) }
      }
    }
    .onDisappear { asking.leave() }
  }

  private func ask() {
    let ask = AdultAsk.add(
      givenName: trimmed(givenName), familyName: trimmed(familyName), relation: relation)

    asking.run("adult", ask) {
      await dependencies.family.ask(ask, for: childID, key: $0)
    } then: { _ in
      dismiss()
    }
  }

  private func trimmed(_ name: String) -> String {
    name.trimmingCharacters(in: .whitespacesAndNewlines)
  }
}

/// What everyone with the child should know, for the office to write down.
struct CorrectAlertPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { CorrectAlertSheet(childID: childID) }
}

private struct CorrectAlertSheet: View {
  private static let mostWords = 2000

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss

  let childID: String

  @State private var words = ""
  @State private var telling = OneChange()

  private var said: String { words.trimmingCharacters(in: .whitespacesAndNewlines) }

  var body: some View {
    let title = Text("What should everyone know?", tableName: "Family")

    FormSheet(
      title: title, action: Text("Tell the office", tableName: "Family"),
      isBusy: telling.running != nil, canSend: !said.isEmpty,
      problem: telling.problem == nil ? nil : .notSaved, send: tell
    ) {
      WordsField(text: $words, label: title, limit: Self.mostWords)
    }
    .onDisappear { telling.leave() }
  }

  private func tell() {
    telling.run("alert", said) {
      await dependencies.family.correctAlert(said, for: childID, key: $0)
    } then: { _ in
      dismiss()
    }
  }
}
