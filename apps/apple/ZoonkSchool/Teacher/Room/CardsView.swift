import SwiftUI

/// The room through the phone: whose cards are read, how many, and what they say as a whole. Never who
/// said what.
struct CardsView: View {
  /// Opened on one student or, with none, on the whole class.
  private struct Tapping: Identifiable {
    let studentID: String?
    var id: String { studentID ?? "" }
  }

  @State private var tapping: Tapping?

  let run: RoomRun
  let store: RoomStore

  var body: some View {
    let asked = run.current
    let here = run.room.here

    VStack(spacing: 0) {
      CardsCamera(
        holders: Dictionary(
          here.compactMap { one in
            one.number.map { ($0, .init(id: one.id, name: one.name.short)) }
          }
        ) { $1 },
        read: Set(asked.answers.keys), round: asked.id
      ) { cards in
        store.change { run in
          for (id, choice) in cards where choice < run.question.choices {
            run.answer(RoomAnswer(studentID: id, choice: choice, at: .now, isTapped: false))
          }
        }
      }

      VStack(spacing: 12) {
        HStack {
          count(asked.answered, of: here.count)
          Spacer()
          Button {
            tapping = Tapping(studentID: nil)
          } label: {
            Label {
              Text(
                "Tap a student", tableName: "Teacher",
                comment: "[button] A teacher taps the answer of a student who has no card.")
            } icon: {
              Image(systemName: "person.2")
            }
            .labelStyle(.iconOnly)
          }
          .buttonStyle(.ghost.icon.onEdge(.trailing))
        }
        .listRowEdges()
        .pageColumnFrame()

        if !run.isTest {
          let bars = asked.bars(run.question)

          VStack(spacing: 4) {
            ForEach(bars.indices, id: \.self) { index in
              HStack(spacing: 12) {
                Text(verbatim: letter(of: index)).typeStyle(.rowTitle).frame(minWidth: 16)
                CountBar(count: bars[index], most: bars.max() ?? 0, isRight: false)
              }
              .accessibilityElement(children: .combine)
            }
          }
          .listRowEdges()
          .pageColumnFrame()
        }

        WhoAnswered(students: here, answered: Set(asked.answers.keys)) {
          tapping = Tapping(studentID: $0)
        }
        .listRowEdges()
        .pageColumnFrame()
      }
      .padding(.top, 16)
    }
    .bottomBar {
      Button {
        store.change { $0.show() }
      } label: {
        if run.isTest {
          Text(
            "Save the answers", tableName: "Teacher",
            comment: "Keeps what a class answered to one question of a test, which nobody sees yet."
          )
        } else {
          Text(
            "Show everyone the answer", tableName: "Teacher",
            comment: "[button] Puts the right answer on the class's big screen.")
        }
      }
      .buttonStyle(.mainAction)
      .disabled(asked.answered == 0)
    }
    // Its bar keeps the page's column, where the question's list had it, not a task's narrower one.
    .environment(\.isTaskScreen, false)
    .presentsSheet(item: $tapping) { start in
      TapStudents(
        students: here, answered: Set(asked.answers.keys), words: run.question.choiceWords,
        startID: start.studentID
      ) { id, choice in
        store.change {
          $0.answer(RoomAnswer(studentID: id, choice: choice, at: .now, isTapped: true))
        }
      }
    }
  }

  private func count(_ answered: Int, of: Int) -> some View {
    let words = String(
      localized: "\(answered) of \(of)", table: "Teacher",
      comment: "How many students are here, of how many in the class.")
    return BigQuantity(words, style: .heroTitle).announcesStatus(words)
  }
}

/// The class's faces, faded until each answers. There's no check, which would read as right. A tap
/// answers for whoever has no card.
private struct WhoAnswered: View {
  let students: [Room.Student]
  let answered: Set<String>
  let pick: (String) -> Void

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    ScrollView {
      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 8
      ) {
        ForEach(students) { student in
          let hasAnswered = answered.contains(student.id)

          Button {
            pick(student.id)
          } label: {
            VStack(spacing: 2) {
              PersonFace(
                person: FacePerson(id: student.personID, initials: student.name.initials),
                size: 36
              )
              .opacity(hasAnswered ? 1 : 0.3)
              Text(verbatim: student.name.short)
                .typeStyle(hasAnswered ? .small.weight(.medium) : .small)
                .dynamicTypeSize(...DynamicTypeSize.large)
                .foregroundStyle(hasAnswered ? Color(.foreground) : .mutedForeground)
                .lineLimit(1)
            }
            .frame(maxWidth: .infinity, minHeight: 44)
            .contentShape(.rect)
          }
          .buttonStyle(.press)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(
            hasAnswered
              ? Text(
                "\(student.name.full), answered", tableName: "Teacher",
                comment: "A student has answered. The variable is the student.")
              : Text(verbatim: student.name.full)
          )
          .accessibilityAddTraits(.isButton)
          .accessibilityAction(.default) { pick(student.id) }
        }
      }
    }
    .scrollBounceBehavior(.basedOnSize)
    .frame(maxHeight: 232)
    .animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: answered)
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("Who has answered", tableName: "Teacher"))
  }
}

/// Who has answered, and a tap for whoever has no card, holds a covered one or can't hold it up. It
/// shows that someone answered and never what.
private struct TapStudents: View {
  @Environment(\.dismiss) private var dismiss
  @State private var pickedID: String?
  private let faceWidth = FaceWidth()

  let students: [Room.Student]
  let answered: Set<String>
  let words: [String]
  let startID: String?
  let answer: (_ student: String, _ choice: Int) -> Void

  init(
    students: [Room.Student], answered: Set<String>, words: [String], startID: String?,
    answer: @escaping (_ student: String, _ choice: Int) -> Void
  ) {
    self.students = students
    self.answered = answered
    self.words = words
    self.startID = startID
    self.answer = answer
    _pickedID = State(initialValue: startID)
  }

  var body: some View {
    let picked = students.first { $0.id == pickedID }

    DetailsSheet(
      title: Text("Who has answered", tableName: "Teacher"),
      note: picked.map { student in
        BarNote { Text(verbatim: student.name.short).typeStyle(.rowTitle).lineLimit(1) }
      }
    ) {
      FaceGrid(faceWidth: faceWidth.value) {
        ForEach(students) { student in
          let hasAnswered = answered.contains(student.id)

          FaceTile(
            id: student.personID, name: student.name,
            tone: student.id == pickedID ? .outline : .plain, isOn: hasAnswered
          ) { pickedID = student.id }
          // No check, which would read as right.
          .opacity(hasAnswered || student.id == pickedID ? 1 : 0.4)
        }
      }
      .listBlock()
    } footer: {
      HStack(spacing: 8) {
        ForEach(words.enumerated(), id: \.offset) { choice, text in
          Button {
            guard let pickedID else { return }
            answer(pickedID, choice)
            if startID == nil { self.pickedID = nil } else { dismiss() }
          } label: {
            Text(verbatim: letter(of: choice))
          }
          .buttonStyle(.outline)
          .accessibilityLabel(Text(verbatim: "\(letter(of: choice)), \(text)"))
        }
      }
      .disabled(picked == nil)
    }
  }
}
