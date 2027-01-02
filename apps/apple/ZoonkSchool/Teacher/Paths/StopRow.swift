import SwiftUI
import ZoonkSchoolsAPI

/// What is said of an activity under its name.
enum StopLine {
  static var done: String {
    String(
      localized: "Done", table: "Look",
      comment: "[completion-status] Said after the name of what's finished.")
  }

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

private let stopInset: CGFloat = 6

/// An activity in a list: its picture, its name and a line about it. Large words get the whole width, under
/// the picture, and `button` stays at the row's end.
struct StopWords<Mark: View>: View {
  let stop: ShownStop
  let line: String
  /// What's over its end with large words, which the picture's line leaves the room for.
  let button: StopButton?
  @ViewBuilder let mark: Mark

  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    Group {
      if isStacked {
        VStack(alignment: .leading, spacing: 14) {
          HStack(spacing: 18) {
            picture
            mark
            Spacer(minLength: 0)
            button.hidden()
          }
          words
        }
      } else {
        HStack(spacing: 8) {
          HStack(spacing: 18) {
            picture
            words
          }
          mark
        }
      }
    }
    .padding(.vertical, stopInset)
  }

  private var picture: some View { StopPicture(stop: stop, side: 52) }

  private var words: some View {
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
}

extension View {
  /// That activity beside what can be done with it here.
  func beside(_ button: StopButton?) -> some View { modifier(BesideStop(button: button)) }
}

private struct BesideStop: ViewModifier {
  let button: StopButton?

  @Environment(\.stacksContent) private var isStacked

  func body(content: Content) -> some View {
    let shown = content.frame(maxWidth: .infinity, alignment: .leading)

    if isStacked {
      shown.overlay(alignment: .topTrailing) {
        button.padding(.top, stopInset)
      }
    } else {
      HStack(spacing: 12) {
        shown
        button
      }
    }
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
    shown.beside(button)

    if isOpen {
      PracticeQuestions(
        read: dependencies.teacher.paths.questions[
          .init(classSubjectID: classSubjectID, questionIDs: stop.questionIDs)])
    }
  }

  @ViewBuilder private var shown: some View {
    if stop.state == .ready, let lesson = stop.lessonID {
      Link(destination: page(of: lesson)) { words { opens(OutsideMark()) } }
        .buttonStyle(.press)
    } else if stop.state == .ready {
      Button {
        withAnimation(reduceMotion ? nil : .snappy(duration: 0.2)) { isOpen.toggle() }
      } label: {
        words {
          opens(
            Image(systemName: "chevron.forward").rotationEffect(.degrees(isOpen ? 90 : 0)))
        }
      }
      .buttonStyle(.press)
      .accessibilityValue(
        isOpen
          ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
          : Text(
            "Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed"))
    } else {
      words { EmptyView() }.accessibilityElement(children: .combine)
    }
  }

  private func words(@ViewBuilder mark: () -> some View) -> some View {
    StopWords(
      stop: ShownStop(stop), line: StopLine.words(of: stop), button: button, mark: mark
    )
    .contentShape(.rect)
  }

  private func opens(_ mark: some View) -> some View {
    mark
      .typeStyle(.meta.weight(.semibold))
      .foregroundStyle(.mutedForeground)
      .accessibilityHidden(true)
  }

  private func page(of lesson: String) -> URL {
    WebAddress.school(
      "classes/\(paths.classID)/show/\(lesson)", query: ["path": "1", "subject": classSubjectID])
  }
}
