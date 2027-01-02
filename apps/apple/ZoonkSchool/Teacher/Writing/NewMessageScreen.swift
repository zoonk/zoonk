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

/// Who gets it, and how many, stand over the box and on the button, so a note about one child's pencils
/// never goes to 26 families.
private struct Writing: View {
  @Environment(\.stacksContent) private var isStacked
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

  private var isSending: Bool { sending.running != nil }

  private var title: String {
    student.map { $0.adults.asList } ?? String(localized: NewMessagePage.title)
  }

  init(page: NewMessagePage, recipients: MessageRecipients?) {
    self.page = page
    self.recipients = recipients
    _draft = State(initialValue: MessageDraft(about: page.personID))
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
        Section { whoFor(recipients, draft.chosen(from: .init(recipients))).listBlock() }
          .disabled(isSending)
      }

      Section {
        VStack(alignment: .leading, spacing: 12) {
          WritingField(
            text: $draft.words, limit: MessageDraft.mostLetters, prompt: words, minHeight: 160,
            startsFocused: true)
          Group {
            if isToOne(to) {
              Text("The school keeps these messages.", tableName: "Teacher")
            } else {
              Text(
                "\(Text("Each family answers only you.", tableName: "Teacher", comment: "Under a message to many families, for a teacher used to group chats: no family sees another's answer.")) \(Text("The school keeps these messages.", tableName: "Teacher"))"
              )
            }
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
        .listBlock()
      }
      // What's on its way is what they see, until it's sent or didn't go.
      .disabled(isSending)

      Section {
        VStack(alignment: .leading, spacing: 20) {
          ChipChoices(
            title: Text(
              "What do they answer?", tableName: "Teacher",
              comment: "Over what a message to families asks back, such as yes or no.")
          ) {
            ForEach(MessageDraft.Asks.allCases, id: \.self) { asks in
              ToggleChip(isOn: draft.asks == asks, kind: .one) {
                draft.asks = asks
              } label: {
                Label {
                  Text(asks.words)
                } icon: {
                  Image(systemName: asks.symbol)
                }
              }
            }
          }
          if draft.asks == .choice { AnswerFields(answers: $draft.answers) }
        }
        .listBlock()
      }
      .disabled(isSending)

      if let to {
        Delivery(people: draft.chosen(from: to))
      }
    }
    .barTitleAfterHero(title)
    .bottomBar(note: note(to: to).map { BarNote($0) }) {
      BusyButton(isBusy: isSending) {
        if let message { send(message) }
      } label: {
        sendWords(to)
      }
      .buttonStyle(.mainAction)
      .disabled(message == nil)
    }
    .presentsSheet(isPresented: $isPicking) {
      if let recipients { WhoseFamilies(recipients: recipients, draft: $draft) }
    }
    .onVisitEnd { sending.leave() }
  }

  private func isToOne(_ to: MessageDraft.Recipients?) -> Bool {
    student != nil || to.map { draft.chosen(from: $0).count == 1 } == true
  }

  private func sendWords(_ to: MessageDraft.Recipients?) -> Text {
    to.map { to in
      Text(
        "Send to \(student == nil ? draft.chosen(from: to).count(where: \.isReached) : 1) families",
        tableName: "Teacher", comment: "[button] Sends a message to so many families.")
    }
      ?? Text(
        "Send to the whole school", tableName: "Teacher",
        comment: "[button] Sends a message to every family of a school.")
  }

  /// Who gets it. A press changes it.
  private func whoFor(
    _ recipients: MessageRecipients, _ people: [MessageDraft.Student]
  ) -> some View {
    Button {
      isPicking = true
    } label: {
      HStack(spacing: 12) {
        ClassCircle(name: recipients.className, isNamed: true, isOnCard: true, size: 44)
        VStack(alignment: .leading, spacing: 2) {
          Text(
            "\(people.count(where: \.isReached)) families", tableName: "Teacher",
            comment: "How many families a message goes to."
          )
          .typeStyle(.sectionTitle)
          Group {
            if draft.who == .everyone {
              Text(
                "All of \(recipients.className)", tableName: "Teacher",
                comment:
                  "A message goes to every family of one class. The variable is the class, such as 7B."
              )
            } else {
              Text(verbatim: people.map(\.name).asList)
            }
          }
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
          .lineLimit(2)
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        if !isStacked {
          FaceStack(
            people: recipients.students.filter { one in people.contains { $0.id == one.personId } }
              .prefix(3).map { FacePerson(id: $0.personId, name: $0.fullName) }, size: 32)
        }
      }
      .disclosureSelect()
      .padding(.horizontal, 16)
      .padding(.vertical, 12)
      .background(
        Color.muted.opacity(0.7), in: .rect(cornerRadius: Radius.xl, style: .continuous))
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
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
}

extension MessageDraft.Asks {
  fileprivate var symbol: String {
    switch self {
    case .nothing: "checkmark"
    case .yesNo: "hand.thumbsup"
    case .signature: "signature"
    case .file: "camera"
    case .choice: "list.bullet"
    }
  }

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

/// Everybody, a group the class's own records suggest, or the ones pressed. It keeps whom it was for
/// until the teacher confirms somebody else.
private struct WhoseFamilies: View {
  @Environment(\.dismiss) private var dismiss
  @State private var who: MessageDraft.Who
  @State private var picked: Set<String>

  let recipients: MessageRecipients
  @Binding var draft: MessageDraft

  init(recipients: MessageRecipients, draft: Binding<MessageDraft>) {
    self.recipients = recipients
    _draft = draft
    _who = State(initialValue: draft.wrappedValue.who)
    _picked = State(initialValue: draft.wrappedValue.pickedIDs)
  }

  private var chosen: Set<String> {
    switch who {
    case .everyone: Set(recipients.students.map(\.personId))
    case .picked: picked
    case .group(let id): Set(recipients.groups.first { $0.id == id }?.personIds ?? [])
    }
  }

  var body: some View {
    let chosen = chosen

    DetailsSheet(
      title: Text(
        "Whose families?", tableName: "Teacher",
        comment: "Over a class's students, to pick whose families get a message.")
    ) {
      Section {
        FlowLayout(spacing: 8) {
          chip(
            Text(
              "All \(recipients.students.count)", tableName: "Teacher",
              comment:
                "A message goes to every family of one class. The variable is how many students."),
            .everyone)
          ForEach(recipients.groups, id: \.id) { group in
            chip(Text(verbatim: Self.words(for: group)), .group(group.id))
          }
        }
        .listBlock()
      }
      Section {
        FaceWall(
          people: recipients.students.map { student in
            FaceWall.Person(
              id: student.personId, name: Self.shown(student),
              isPicked: chosen.contains(student.personId)
            ) { press(student.personId) }
          }
        )
        .listBlock()
      }
    } footer: {
      Button {
        if who == .picked { draft.pick(picked) } else { draft.who = who }
        dismiss()
      } label: {
        Text(
          "Done", tableName: "Teacher",
          comment: "[button] Ends what a person was doing and closes it.")
      }
      .buttonStyle(.mainAction)
      .disabled(chosen.isEmpty)
    }
  }

  private func chip(_ words: Text, _ whom: MessageDraft.Who) -> some View {
    ToggleChip(isOn: who == whom, kind: .one) {
      who = whom
    } label: {
      words
    }
  }

  /// From everybody, the first press starts over with that one: it's shorter than taking out all the
  /// others.
  private func press(_ id: String) {
    picked = (who == .everyone ? [] : chosen).symmetricDifference([id])
    who = .picked
  }

  private static func shown(_ student: MessageRecipients.StudentsPayloadPayload) -> ShownName {
    ShownName(
      full: student.fullName, initials: FacePerson.initials(of: student.fullName),
      kept: student.name, short: student.name)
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

/// The answers a family picks one of.
private struct AnswerFields: View {
  @Binding var answers: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(answers.indices, id: \.self) { index in
        LineField(
          text: $answers[index],
          title: Text(
            "Answer \(index + 1)", tableName: "Teacher",
            comment: "[answer-option] One of the answers families choose from."),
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

/// In how many languages it goes, and whose family wouldn't get it.
private struct Delivery: View {
  /// Past these, how many is enough: a teacher can't read a class of names under a box.
  private static let mostNames = 4

  let people: [MessageDraft.Student]

  var body: some View {
    var seen: Set<String> = []
    let languages = people.flatMap(\.languages).filter { seen.insert($0).inserted }
    let unreached = people.filter { !$0.isReached }

    if languages.count > 1 || !unreached.isEmpty {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          if languages.count > 1 { LanguagesFact(languages: languages) }

          if !unreached.isEmpty {
            FactLine(symbol: "exclamationmark.triangle", color: .warning) {
              if unreached.count > Self.mostNames {
                Text(
                  "Nobody gets messages for \(unreached.count) students", tableName: "Teacher",
                  comment:
                    "How many of a class's students have no adult who gets messages, before one is sent."
                )
              } else {
                Text(
                  "Nobody gets messages for \(unreached.map(\.name).asList)",
                  tableName: "Teacher",
                  comment: "The names of students with no adult who gets messages.")
              }
            }
          }
        }
        .typeStyle(.body)
        .listBlock()
      }
    }
  }
}
