import SwiftUI

extension View {
  /// What this device's attendance needs its teacher for, over whatever place is open. Closed, it's
  /// asked again at the next opening.
  func asksWhichIsRight() -> some View { modifier(AsksWhichIsRight()) }
}

private struct AsksWhichIsRight: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var later: Set<UUID> = []
  @State private var shown: UUID?

  func body(content: Content) -> some View {
    content.presentsSheet(item: asked) { asked in
      Question(asked: asked.waiting)
        .onAppear { shown = asked.id }
    }
  }

  private var asked: Binding<Asked?> {
    Binding {
      guard router.isTop(0) else { return nil }
      return dependencies.teacher.attendance.onDevice
        .first { !$0.content.isReady && !later.contains($0.key) }
        .map(Asked.init)
    } set: { next in
      if next == nil, let shown { later.insert(shown) }
    }
  }
}

private struct Asked: Identifiable {
  let waiting: Waiting<RollOnDevice>
  var id: UUID { waiting.key }
}

/// One child at a time, as large as the question deserves. The last answer saves them all.
private struct Question: View {
  private struct Answer: Identifiable {
    let id: String
    /// Who said it, over nobody when it's only asked.
    var by: String?
    /// Nothing for one who's here.
    let code: String?
    var isTheirs = false
  }

  @Environment(SchoolDependencies.self) private var dependencies
  /// What was said of each so far: whether it's what the other person said, and its code.
  @State private var said: [String: Answer] = [:]

  let asked: Waiting<RollOnDevice>

  private var roll: RollOnDevice { asked.content }
  private var people: [RollOnDevice.Person] { roll.theirs == nil ? roll.unseen : roll.disputed }

  var body: some View {
    let index = min(said.count, people.count - 1)

    DetailsSheet(title: Text(verbatim: asked.label)) {
      if people.indices.contains(index) {
        let person = people[index]

        Section {
          VStack(spacing: 20) {
            PersonFace(person: FacePerson(id: person.id, name: person.name), size: 88)
            VStack(spacing: 8) {
              title(person.name).typeStyle(.pageTitle).accessibilityAddTraits(.isHeader)
              line.typeStyle(.body).foregroundStyle(.mutedForeground)
            }
            .multilineTextAlignment(.center)
            .fixedSize(horizontal: false, vertical: true)

            HStack(alignment: .top, spacing: 12) {
              ForEach(answers(of: person)) { answer in button(answer, of: person) }
            }

            if people.count > 1 {
              Text("\(index + 1) of \(people.count)", tableName: "Look")
                .typeStyle(.note.monospacedDigit())
                .foregroundStyle(.mutedForeground)
            }
          }
          .frame(maxWidth: .infinity)
          .listBlock()
        }
      }
    }
  }

  private func title(_ name: String) -> Text {
    roll.theirs == nil
      ? Text(
        "Is \(name) here?", tableName: "Teacher",
        comment: "Asks a teacher whether a student is in class now.")
      : Text(
        "Was \(name) here?", tableName: "Teacher",
        comment: "Asks a teacher whether a student was in class.")
  }

  private var line: Text {
    guard roll.theirs != nil else {
      return Text(
        "They weren’t on your list for \(asked.label)", tableName: "Teacher",
        comment:
          "Why a teacher is asked about a student: they weren't on the list when attendance was taken."
      )
    }

    return Text(
      "You and \(other) both took \(asked.label)’s attendance on \(PlanDate.weekdayName(roll.input.day))",
      tableName: "Teacher",
      comment:
        "Why a teacher is asked whether a student was in class: somebody else took attendance too and said something else. The last is a day, such as Thursday."
    )
  }

  private var other: String {
    roll.theirs?.takenBy ?? String(localized: "Someone else", table: "Teacher")
  }

  private func answers(of person: RollOnDevice.Person) -> [Answer] {
    guard let theirs = roll.theirs else {
      return [Answer(id: "away", code: roll.codes.away?.key), Answer(id: "here", code: nil)]
    }

    return [
      Answer(
        id: "mine", by: String(localized: "You", table: "Teacher"),
        code: roll.input.marks[person.id]),
      Answer(id: "theirs", by: other, code: theirs.marks[person.id], isTheirs: true),
    ]
  }

  private func button(_ answer: Answer, of person: RollOnDevice.Person) -> some View {
    VStack(spacing: 8) {
      Button {
        say(answer, of: person)
      } label: {
        Text(verbatim: name(of: answer.code))
      }
      .buttonStyle(.outline)
      .controlSize(.extraLarge)
      .buttonSizing(.flexible)
      .accessibilityHint(answer.by.map { Text(verbatim: $0) } ?? Text(verbatim: ""))

      if let by = answer.by {
        Text(verbatim: by)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .accessibilityHidden(true)
      }
    }
    .frame(maxWidth: .infinity)
  }

  private func say(_ answer: Answer, of person: RollOnDevice.Person) {
    said[person.id] = answer
    guard said.count == people.count else { return }

    dependencies.teacher.attendance.answer(
      asked,
      roll.theirs == nil
        ? roll.input.marks.merging(said.compactMapValues(\.code)) { $1 }
        : roll.takingTheirs(for: Set(said.filter(\.value.isTheirs).keys)))
  }

  private func name(of code: String?) -> String {
    roll.codes.of(code)?.name(in: roll.languages)
      ?? String(localized: "Here", table: "Teacher", comment: "A student who isn't missing.")
  }
}
