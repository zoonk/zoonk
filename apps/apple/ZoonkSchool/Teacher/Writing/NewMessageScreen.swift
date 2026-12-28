import SwiftUI
import ZoonkSchoolsAPI

/// Writing to families: of one class, of a whole school, or `personID`'s alone.
struct NewMessagePage: SchoolPage {
  let to: MessageTo
  var personID: String?

  fileprivate static let title = LocalizedStringResource(
    "New message", table: "Teacher", comment: "[button] Writes to families.")

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .messages }
  var screen: some View { NewMessageScreen(page: self) }
}

private struct NewMessageScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss

  let page: NewMessagePage

  var body: some View {
    NavigationStack {
      Group {
        switch page.to {
        case .school: Writing(page: page, recipients: nil)
        case .schoolClass(let id): toClass(dependencies.teacher.writing.recipients[id])
        }
      }
      .taskClose { CloseButton { dismiss() } }
    }
  }

  private func toClass(_ read: Resource<MessageRecipients>) -> some View {
    Group {
      switch read.state {
      case .loaded(let recipients):
        let one = page.personID.map { id in recipients.students.first { $0.personId == id } }

        switch one {
        // Somebody who left the class since has their family's talk, and nothing new to get from it.
        case .some(nil): PageNotFound()
        case .some(let student?) where student.adults.isEmpty:
          NobodyToWrite(student: student, recipients: recipients)
        case .some, nil: Writing(page: page, recipients: recipients)
        }
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .loads(read, refreshable: false)
  }
}

/// In place of a box whose words would reach nobody: what's missing, and who adds it.
struct NobodyInFamily: View {
  @Environment(SchoolSessions.self) private var sessions

  let schoolID: String

  var body: some View {
    let canAdd =
      sessions.current?.who.schools.first { $0.id == schoolID }?.areas["contacts"] == .change

    FactLine(symbol: "exclamationmark.triangle", color: .warning) {
      canAdd
        ? Text(
          "Nobody in this family gets messages yet. Add an email.", tableName: "Teacher")
        : Text(
          "Nobody in this family gets messages yet. Ask the office to add an email.",
          tableName: "Teacher")
    }
    .typeStyle(.body)
  }
}

private struct NobodyToWrite: View {
  let student: MessageRecipients.StudentsPayloadPayload
  let recipients: MessageRecipients

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(student.name, supporting: Text(verbatim: recipients.className)).listBlock()
        NobodyInFamily(schoolID: recipients.schoolId).listBlock()
      }
    }
    .barTitleAfterHero(student.name)
  }
}

/// It starts with the fewest it could be for, and the whole class is one tap away.
private struct Writing: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var draft: MessageDraft
  @State private var sending = OneChange()
  @State private var isPicking = false

  let page: NewMessagePage
  let recipients: MessageRecipients?

  /// The one whose family it's for, when it's for no other.
  private var student: MessageRecipients.StudentsPayloadPayload? {
    recipients?.students.first { $0.personId == page.personID }
  }

  private var title: String {
    student.map { $0.adults.asList } ?? String(localized: NewMessagePage.title)
  }

  init(page: NewMessagePage, recipients: MessageRecipients?) {
    self.page = page
    self.recipients = recipients
    _draft = State(
      initialValue: MessageDraft(
        to: recipients.map(MessageDraft.Recipients.init), about: page.personID))
  }

  var body: some View {
    let to = recipients.map(MessageDraft.Recipients.init)
    let message = draft.message(to: to)
    let words = Text("Your message", tableName: "Teacher")

    ZoonkList {
      Section {
        PageHeader(
          title,
          supporting: student.map {
            Text(verbatim: [$0.name, recipients?.className].compactMap(\.self).joinedFacts())
          }
        )
        .listBlock()
      }

      if let recipients, student == nil {
        Section {
          ChipChoices(title: Text("Who needs this?", tableName: "Teacher")) {
            ForEach(recipients.groups, id: \.id) { group in
              chip(Text(verbatim: Self.words(for: group)), draft.who == .group(group.id)) {
                draft.who = .group(group.id)
              }
            }
            chip(
              Text(
                "Pick students", tableName: "Teacher",
                comment: "Picks one or a few students whose families get a message."),
              draft.who == .picked
            ) { isPicking = true }
            chip(
              Text(
                "All of \(recipients.className)", tableName: "Teacher",
                comment:
                  "A message goes to every family of one class. The variable is the class, such as 7B."
              ), draft.who == .everyone
            ) { draft.who = .everyone }
          }
          .listBlock()
        }
      }

      Section {
        VStack(alignment: .leading, spacing: 12) {
          WritingField(
            text: $draft.words, limit: MessageDraft.mostLetters, prompt: words, minHeight: 132,
            startsFocused: true)
          Text("The school keeps these messages.", tableName: "Teacher")
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
        .listBlock()
      }

      Section {
        VStack(alignment: .leading, spacing: 20) {
          ChipChoices(title: Text("What do you need back?", tableName: "Teacher")) {
            ForEach(MessageDraft.Asks.allCases, id: \.self) { asks in
              chip(Text(asks.words), draft.asks == asks) { draft.asks = asks }
            }
          }
          if draft.asks == .choice { AnswerFields(answers: $draft.answers) }
        }
        .listBlock()
      }

      if let to {
        Delivery(
          people: draft.chosen(from: to), isPicked: draft.who == .picked && student == nil)
      }
    }
    .barTitleAfterHero(title)
    .bottomBar(note: note(to: to).map { BarNote($0) }) {
      BusyButton(isBusy: sending.running != nil) {
        if let message { send(message) }
      } label: {
        Text("Send", tableName: "Teacher")
      }
      .buttonStyle(.mainAction)
      .disabled(message == nil)
    }
    .presentsSheet(isPresented: $isPicking) {
      PickStudents(students: to?.students ?? [], picked: draft.pickedIDs) { draft.pick($0) }
    }
    .onVisitEnd { sending.leave() }
  }

  private func chip(_ words: Text, _ isOn: Bool, pick: @escaping () -> Void) -> some View {
    ToggleChip(isOn: isOn, kind: .one, action: pick) { words }
  }

  private func send(_ message: MessageDraft.Message) {
    let (writing, to) = (dependencies.teacher.writing, page.to)

    sending.run("send", message) { key in
      await writing.send(message, to: to, key: key)
    } then: { deliveryID in
      if message.isTalk {
        router.open(TalkPage(deliveryID: deliveryID, isJustSent: true))
      } else {
        router.open(SentMessagePage(deliveryID: deliveryID, isJustSent: true))
      }
    }
  }

  /// Why it didn't leave, or can't.
  private func note(to recipients: MessageDraft.Recipients?) -> LocalizedStringResource? {
    if let problem = sending.problem { return Self.words(for: problem) }
    return recipients.map(draft.hasLostItsGroup) == true ? Self.classChanged : nil
  }

  private static let classChanged = LocalizedStringResource(
    "This class changed. Look at who it’s for again.", table: "Teacher")

  /// Why it didn't leave, in a teacher's words.
  private static func words(for problem: ChangeProblem) -> LocalizedStringResource {
    switch problem.reason {
    case "classChanged": classChanged
    case "nobodyToTell":
      LocalizedStringResource(
        "None of these families gets messages yet.", table: "Teacher")
    default:
      LocalizedStringResource("That didn’t get through. Try again.", table: "Teacher")
    }
  }

  /// What they have in common, such as "3 without “Chapter 2”".
  private static func words(for group: MessageRecipients.GroupsPayloadPayload) -> String {
    let count = group.personIds.count
    let title = group.title ?? ""

    return switch group.why {
    case .away:
      String(
        localized: "\(count) away today", table: "Teacher",
        comment: "Students who aren't at school today, as people to write to.")
    case .notHandedIn:
      String(
        localized: "\(count) without “\(title)”", table: "Teacher",
        comment:
          "Students who didn't hand in one piece of work, as people to write to. The second variable is the work's title."
      )
    case .saidNothing, .unrecognized:
      String(
        localized: "\(count) haven’t answered “\(title)”", table: "Teacher",
        comment:
          "Students whose family didn't answer an earlier message, as people to write to. The second variable is what it said."
      )
    }
  }
}

extension MessageDraft.Asks {
  fileprivate var words: LocalizedStringResource {
    switch self {
    case .nothing:
      LocalizedStringResource(
        "Nothing", table: "Teacher", comment: "What a message to families asks back.")
    case .yesNo:
      LocalizedStringResource(
        "Yes or no", table: "Teacher", comment: "What a message to families asks back.")
    case .signature:
      LocalizedStringResource(
        "Their OK, signed", table: "Teacher", comment: "What a message to families asks back.")
    case .file:
      LocalizedStringResource(
        "A photo or file", table: "Teacher", comment: "What a message to families asks back.")
    case .choice:
      LocalizedStringResource(
        "Pick one", table: "Teacher", comment: "What a message to families asks back.")
    }
  }
}

/// Keeps whom it was for until the teacher confirms somebody else.
private struct PickStudents: View {
  @Environment(\.dismiss) private var dismiss
  @State private var picked: Set<String>

  let students: [MessageDraft.Student]
  let pick: (Set<String>) -> Void

  init(
    students: [MessageDraft.Student], picked: Set<String>, pick: @escaping (Set<String>) -> Void
  ) {
    self.students = students
    self.pick = pick
    _picked = State(initialValue: picked)
  }

  var body: some View {
    DetailsSheet(title: Text("Students", tableName: "Teacher")) {
      FlowLayout(spacing: 8) {
        ForEach(students) { student in
          ToggleChip(Text(verbatim: student.name), isOn: picked.contains(student.id)) {
            picked.formSymmetricDifference([student.id])
          }
        }
      }
      .listBlock()
    } footer: {
      Button {
        pick(picked)
        dismiss()
      } label: {
        Text("Save", tableName: "Teacher")
      }
      .buttonStyle(.mainAction)
      .disabled(picked.isEmpty)
    }
  }
}

/// The answers a family picks one of.
private struct AnswerFields: View {
  @Binding var answers: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(answers.indices, id: \.self) { index in
        LineField(
          text: $answers[index], title: Text("Answer \(index + 1)", tableName: "Teacher"),
          limit: MessageDraft.mostAnswerLetters)
      }

      if answers.count < MessageDraft.mostAnswers {
        Button {
          answers.append("")
        } label: {
          Label {
            Text("Add an answer", tableName: "Teacher")
          } icon: {
            Image(systemName: "plus")
          }
        }
        .buttonStyle(.ghost.onEdge(.leading))
      }
    }
  }
}

/// Whom it goes to by name, in how many languages, and whose family wouldn't get it.
private struct Delivery: View {
  let people: [MessageDraft.Student]
  let isPicked: Bool

  var body: some View {
    var seen: Set<String> = []
    let languages = people.flatMap(\.languages).filter { seen.insert($0).inserted }
    let unreached = people.filter { !$0.isReached }
    let isNamed = isPicked && !people.isEmpty

    if isNamed || languages.count > 1 || !unreached.isEmpty {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          if isNamed { Text(verbatim: people.map(\.name).asList) }

          if languages.count > 1 { LanguagesFact(languages: languages) }

          if !unreached.isEmpty {
            FactLine(symbol: "exclamationmark.triangle", color: .warning) {
              Text(
                "Nobody gets messages for \(unreached.map(\.name).asList)",
                tableName: "Teacher",
                comment: "The names of students with no adult who gets messages.")
            }
          }
        }
        .typeStyle(.body)
        .listBlock()
      }
    }
  }
}
