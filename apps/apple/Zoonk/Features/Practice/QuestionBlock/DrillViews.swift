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

/// What the verdict's "Fixed" mark can't say, for Explain: how many entries one answer fixed, as
/// an answer can fix more than the mistake it replays when others were the same mistake, or why a
/// right answer on the day of the miss fixed none yet.
struct FixedMistakesNote: View {
  let grade: MistakePracticeGrade

  static func has(_ grade: MistakePracticeGrade) -> Bool {
    grade.fixedMistakeIds.count > 1 || grade.requiresLaterDay
  }

  var body: some View {
    let count = grade.fixedMistakeIds.count

    Group {
      if count > 1 {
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
  let drill: PracticeDrill?
  let notSure: Bool
  let trap: String?

  /// Whether there's a note to show, which Explain then holds.
  static func has(drill: PracticeDrill?, notSure: Bool, trap: String?) -> Bool {
    (notSure && drill?.kind == .noGuessing) || trap != nil
  }

  var body: some View {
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
