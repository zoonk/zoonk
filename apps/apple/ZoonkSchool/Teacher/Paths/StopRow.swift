import SwiftUI
import ZoonkSchoolsAPI

/// What is said of an activity under its name.
enum StopLine {
  static var done: String { String(localized: "Done", table: "Paths") }

  static var making: String {
    String(
      localized: "Being made", table: "Paths", comment: "A lesson that isn't ready yet.")
  }

  /// How long a lesson takes, how many questions a practice has, or that nobody wrote it yet.
  static func words(of stop: ProposedStop) -> String {
    switch stop.state {
    case .making: making
    case .missing:
      String(
        localized: "\(stop.kind.words), not made yet", table: "Paths",
        comment:
          "Under an activity nobody has written. The variable is a lesson or a practice.")
    case .ready:
      switch stop.kind {
      case .lesson:
        String(
          localized: "Lesson, \(stop.minutes ?? 0) min", table: "Paths",
          comment: "Under a lesson of a learning path.")
      case .practice:
        String(
          localized: "Practice, \(stop.questionIDs.count) questions", table: "Paths",
          comment: "[class-exercises] Under the practice about to be given.")
      }
    }
  }
}

/// Takes an activity out, or puts one in.
struct StopButton: View {
  enum Does {
    case add, takeOut
  }

  let does: Does
  let title: String
  var isBusy = false
  let action: () -> Void

  var body: some View {
    BusyButton(isBusy: isBusy, action: action) {
      Label {
        words
      } icon: {
        Image(systemName: does == .add ? "plus" : "minus")
      }
      .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline.icon)
    .controlSize(.large)
    .accessibilityLabel(words)
  }

  private var words: Text {
    switch does {
    case .add:
      Text(
        "Add \(title)", tableName: "Paths",
        comment: "[button] Puts an activity on a learning path. The variable is its name.")
    case .takeOut:
      Text(
        "Take out \(title)", tableName: "Paths",
        comment: "Takes an activity out of a learning path. The variable is its name.")
    }
  }
}

/// A picture, a name and a line, and what can be done with it at the end.
struct StopWords: View {
  let stop: ShownStop
  let line: String

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    let layout =
      isStacked
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 14))
      : AnyLayout(HStackLayout(spacing: 18))

    layout {
      StopPicture(stop: stop, side: 52)
      VStack(alignment: .leading, spacing: 2) {
        Text(withSigns: stop.title)
          .typeStyle(.rowTitle)
          .wholeWords(stop.title, in: .rowTitle)
          .foregroundStyle(Color(.foreground))
        Text(verbatim: line).typeStyle(.meta).foregroundStyle(.mutedForeground)
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.vertical, 6)
  }
}

/// One activity that could be given: what it is, opened to be seen as a student would, and what can be
/// done with it here.
struct StopRow: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var isOpen = false

  let stop: ProposedStop
  let paths: PathsFor
  let classSubjectID: String
  /// Nil where it has to stay.
  let button: StopButton?

  var body: some View {
    HStack(spacing: 12) {
      shown.frame(maxWidth: .infinity, alignment: .leading)
      button
    }

    if isOpen {
      StopQuestions(
        read: dependencies.teacher.paths.questions[
          .init(classSubjectID: classSubjectID, questionIDs: stop.questionIDs)])
    }
  }

  @ViewBuilder private var shown: some View {
    let words = StopWords(stop: ShownStop(stop), line: StopLine.words(of: stop))

    if stop.state == .ready, let lesson = stop.lessonID {
      Link(destination: page(of: lesson)) { opening(words) { OutsideMark() } }
        .buttonStyle(.press)
    } else if stop.state == .ready {
      Button {
        withAnimation(reduceMotion ? nil : .snappy(duration: 0.2)) { isOpen.toggle() }
      } label: {
        opening(words) {
          Image(systemName: "chevron.forward").rotationEffect(.degrees(isOpen ? 90 : 0))
        }
      }
      .buttonStyle(.press)
      .accessibilityValue(
        isOpen
          ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
          : Text(
            "Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed"))
    } else {
      words.accessibilityElement(children: .combine)
    }
  }

  private func opening(_ words: StopWords, @ViewBuilder mark: () -> some View) -> some View {
    HStack(spacing: 8) {
      words
      mark()
        .typeStyle(.meta.weight(.semibold))
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
    }
    .contentShape(.rect)
  }

  private func page(of lesson: String) -> URL {
    WebAddress.school(
      "classes/\(paths.classID)/show/\(lesson)", query: ["path": "1", "subject": classSubjectID])
  }
}

/// What a practice asks.
private struct StopQuestions: View {
  let read: Resource<[StopQuestion]>

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let questions):
        VStack(alignment: .leading, spacing: 20) {
          ForEach(Array(questions.enumerated()), id: \.element.id) { index, question in
            HStack(alignment: .firstTextBaseline, spacing: 12) {
              Text(index + 1, format: .number)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
                .accessibilityHidden(true)
              VStack(alignment: .leading, spacing: 6) {
                Text(withSigns: question.text).typeStyle(.reading)
                ForEach(question.options, id: \.self) {
                  Text(withSigns: $0).typeStyle(.meta).foregroundStyle(.mutedForeground)
                }
              }
            }
            .accessibilityElement(children: .combine)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, 8)
      case .failed, .empty: PartNotRead(read: read)
      case .idle, .loading: ProgressView().frame(maxWidth: .infinity, minHeight: 96)
      }
    }
    .loads(read, refreshable: false)
  }
}
