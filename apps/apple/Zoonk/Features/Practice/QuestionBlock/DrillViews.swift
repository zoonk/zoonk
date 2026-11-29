import SwiftUI

extension PracticeDrill.Kind {
  /// Each drill's rule has its own mark, the same one its mistake's cause wears in the notebook.
  var systemImage: String {
    switch self {
    case .noGuessing: "hand.raised"
    case .readCarefully: "eye"
    case .reteach: "lightbulb"
    case .retry: "arrow.counterclockwise"
    case .spotTheTrap: "exclamationmark.triangle"
    case .timed: "timer"
    }
  }
}

extension PracticeDrill {
  var line: LocalizedStringResource? {
    switch kind {
    case .reteach:
      isIdeaFirst
        ? LocalizedStringResource(
          "The idea first, then put it to use.", table: "Practice",
          comment: "How a content-gap drill goes, when it shows the lesson's ideas first.")
        : nil
    case .readCarefully, .retry:
      nil
    case .spotTheTrap:
      LocalizedStringResource(
        "There's a trap in here. Find it before you answer.", table: "Practice",
        comment: "How a trap drill goes.")
    case .timed:
      LocalizedStringResource(
        "\(timeLimitSeconds ?? 0) seconds a question, like on the day.", table: "Practice",
        locale: .appLanguage, comment: "How a timed drill goes.")
    case .noGuessing:
      LocalizedStringResource(
        "Only answer when you're sure. Saying you're not sure is fine.", table: "Practice",
        comment: "How a no-guessing drill goes.")
    }
  }
}

/// What the drill asks until it's answered, or the lesson behind a content gap.
struct DrillNoteView: View {
  let drill: PracticeDrill
  var isAnswered = false

  var body: some View {
    if drill.kind == .reteach, let lesson = drill.lesson {
      LessonLinkButton(lessonId: lesson.id)
    } else if !isAnswered, let line = drill.line {
      PracticeCallout(systemImage: drill.kind.systemImage) {
        Text(line).typeWeight(.medium)
      }
    }
  }
}

/// The whole lesson a tap away; the drill waits where it is.
struct LessonLinkButton: View {
  let lessonId: String
  @Environment(\.practiceHooks) private var hooks

  var body: some View {
    Button {
      hooks.navigate(.lesson(lessonId: lessonId))
    } label: {
      Text(
        "Go over the lesson", tableName: "Practice",
        comment: "Opens the lesson a content-gap drill is about.")
    }
    .buttonStyle(.outline)
    .controlSize(.small)
  }
}

struct DrillIdeaView: View {
  let drill: PracticeDrill
  let lesson: PracticeDrill.Lesson

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      VStack(alignment: .leading, spacing: 6) {
        Text(lesson.title).typeStyle(.section)
        if let line = drill.line {
          Text(line).foregroundStyle(.mutedForeground)
        }
      }

      LessonSummaryIdeas(ideas: lesson.ideas)

      LessonLinkButton(lessonId: lesson.id)
    }
  }
}

/// The screen of ideas' bar: Start, and the buddy's Ask beside it.
struct DrillIdeaActions: View {
  let ask: PracticeAskTarget?
  let start: () -> Void
  @Environment(\.practiceHooks) private var hooks

  var body: some View {
    PracticeActionRow {
      PracticeMainButton(
        title: LocalizedStringResource(
          "Start the questions", table: "Practice",
          comment: "Starts a content-gap drill's questions after its idea."),
        action: start)

      if let ask, let askButton = hooks.askButton {
        askButton(ask)
      }
    }
  }
}

/// Its task ends the question when the time runs out; key it by the question. It counts from
/// `start`, so drawing it again never adds time.
struct DrillCountdownView: View {
  /// VoiceOver hears the clock only at these marks: every second would talk over the question.
  private static let warnings = [10, 5]

  let seconds: Int
  let start: Date
  let onTimeUp: () -> Void

  var body: some View {
    let end = start.addingTimeInterval(TimeInterval(seconds))

    HStack(spacing: 12) {
      Image(systemName: "timer").foregroundStyle(.mutedForeground).accessibilityHidden(true)
      ProgressView(timerInterval: start...end, countsDown: true) {
        EmptyView()
      } currentValueLabel: {
        EmptyView()
      }
      PlanDate.countdown(to: end, from: start)
        .typeStyle(.body.weight(.medium).monospaced())
        .frame(minWidth: 44, alignment: .trailing)
        .accessibilityLabel(
          Text(
            "Time left", tableName: "Practice", comment: "VoiceOver label of a timed drill's clock."
          ))
    }
    .task {
      for mark in Self.warnings where end.timeIntervalSinceNow > TimeInterval(mark) {
        try? await Task.sleep(for: .seconds(end.timeIntervalSinceNow - TimeInterval(mark)))
        if Task.isCancelled { return }
        announcePolitely(
          String(
            localized: "\(mark) seconds left", table: "Practice",
            locale: .appLanguage, comment: "VoiceOver: a timed drill's clock is about to run out"))
      }

      try? await Task.sleep(for: .seconds(max(end.timeIntervalSinceNow, 0)))
      if !Task.isCancelled { onTimeUp() }
    }
  }
}

/// Fixed entries leave the notebook, and an answer can fix more than the mistake it replays when
/// others were the same mistake; a right answer on the day of the miss fixes nothing yet. Drawn as
/// the lesson's own note under a verdict ("Saved to your mistakes"), as on the web and Android.
struct FixedMistakesNote: View {
  let grade: MistakePracticeGrade

  var body: some View {
    let count = grade.fixedMistakeIds.count

    Group {
      if count == 1 {
        Text(
          "Mistake fixed. It leaves your notebook.", tableName: "Practice",
          comment: "After answering a saved mistake right.")
      } else if count > 1 {
        Text(
          "\(count) mistakes fixed. They leave your notebook.", tableName: "Practice",
          comment:
            "\"Your notebook\" is the learner's Mistakes notebook. Shown only for 2 or more; one mistake shows \"Mistake fixed. It leaves your notebook.\" instead."
        )
      } else if grade.requiresLaterDay {
        Text(
          "This question comes back another day to make sure.", tableName: "Practice",
          comment:
            "After a right answer to a question the learner missed earlier the same day. A mistake is fixed only by a right answer on a later day."
        )
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
  }
}

struct DrillAnswerNotes: View {
  static var timesUp: String {
    String(
      localized: "Time's up. It counts as a miss, so it comes back.", table: "Practice",
      comment: "After a timed drill's clock ran out.")
  }

  let drill: PracticeDrill?
  let notSure: Bool
  let timedOut: Bool
  let trap: String?

  var body: some View {
    if timedOut {
      QuestionNote(systemImage: "timer") {
        Text(Self.timesUp)
      }
    }

    if notSure, drill?.kind == .noGuessing {
      QuestionNote(systemImage: "hand.raised") {
        Text(
          "Good call. Saying you're not sure beats a guess.", tableName: "Practice",
          comment: "After saying 'I'm not sure' in a no-guessing drill.")
      }
    }

    if let trap {
      QuestionNote(systemImage: "exclamationmark.triangle") {
        LessonRichText(
          String(
            localized: "The trap: \(trap)", table: "Practice",
            comment: "The misconception a trap drill's wrong answer fell for."))
      }
    }
  }
}
