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

private struct Question: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var takesTheirs: Set<String> = []
  /// Each one's code, or nothing for one who's here.
  @State private var said: [String: String] = [:]

  let asked: Waiting<RollOnDevice>

  private var roll: RollOnDevice { asked.content }

  var body: some View {
    DetailsSheet(
      title: roll.theirs == nil
        ? Text("Are they here?", tableName: "Teacher")
        : Text("Which is right?", tableName: "Teacher")
    ) {
      Section {
        Text(verbatim: asked.label)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()

        if let theirs = roll.theirs {
          ForEach(roll.disputed) { choice(about: $0, theirs) }
        } else {
          ForEach(roll.unseen) { unseen($0) }
        }
      }
    } footer: {
      Button {
        dependencies.teacher.attendance.answer(asked, answer)
      } label: {
        Text("Save", tableName: "Teacher")
      }
      .buttonStyle(.mainAction)
      .disabled(!roll.unseen.allSatisfy { said[$0.id] != nil })
    }
  }

  private var answer: RollMarks {
    roll.theirs == nil
      ? roll.input.marks.merging(said.filter { !$0.value.isEmpty }) { $1 }
      : roll.takingTheirs(for: takesTheirs)
  }

  /// Two people said something different about the same student.
  private func choice(about student: RollOnDevice.Person, _ theirs: RollOnDevice.Theirs)
    -> some View
  {
    let mine = name(of: roll.input.marks[student.id])
    let other = name(of: theirs.marks[student.id])
    let isTheirs = takesTheirs.contains(student.id)

    return row(student.name) {
      side(
        Text("You", tableName: "Teacher"), mine, isPicked: !isTheirs,
        said: Text("\(student.name): \(mine), as you said", tableName: "Teacher")
      ) { takesTheirs.remove(student.id) }
      side(
        theirs.takenBy.map { Text(verbatim: $0) } ?? Text("Someone else", tableName: "Teacher"),
        other, isPicked: isTheirs,
        said: Text("\(student.name): \(other), as they said", tableName: "Teacher")
      ) { takesTheirs.insert(student.id) }
    }
  }

  /// A student the class has and this device's attendance says nothing about.
  private func unseen(_ student: RollOnDevice.Person) -> some View {
    row(student.name) {
      ForEach([nil, roll.codes.away?.key], id: \.self) { code in
        let mark = name(of: code)

        ToggleChip(Text(verbatim: mark), isOn: said[student.id] == code ?? "") {
          said[student.id] = code ?? ""
        }
        .accessibilityLabel(Text(verbatim: "\(student.name): \(mark)"))
      }
    }
  }

  private func row(_ name: String, @ViewBuilder choices: () -> some View) -> some View {
    AccessibilityStack(spacing: 8, stackedSpacing: 8) {
      Text(verbatim: name)
        .typeStyle(.rowTitle)
        .frame(maxWidth: .infinity, alignment: .leading)
      FlowLayout(spacing: 8, alignment: .bottom) { choices() }
        .layoutPriority(1)
    }
  }

  /// Who said it, over what they said.
  private func side(
    _ who: Text, _ mark: String, isPicked: Bool, said: Text, pick: @escaping () -> Void
  ) -> some View {
    VStack(spacing: 4) {
      who
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
      ToggleChip(Text(verbatim: mark), isOn: isPicked, action: pick)
        .accessibilityLabel(said)
    }
  }

  private func name(of code: String?) -> String {
    roll.codes.of(code)?.name(in: roll.languages)
      ?? String(
        localized: "Here", table: "Teacher", comment: "A student who isn't missing.")
  }
}
