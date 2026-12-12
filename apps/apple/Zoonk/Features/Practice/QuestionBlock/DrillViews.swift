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
        "There's a trap in here. Find it before you answer.", table: "Practice")
    case .noGuessing:
      LocalizedStringResource(
        "Only answer when you're sure. Saying you're not sure is fine.", table: "Practice")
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
  var inBar = false
  @Environment(\.practiceHooks) private var hooks

  var body: some View {
    Button {
      hooks.navigate(.lesson(lessonId: lessonId))
    } label: {
      Text(
        "Go over the lesson", tableName: "Practice")
    }
    .buttonStyle(.outline)
    .controlSize(inBar ? .large : .small)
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
    }
  }
}

struct DrillIdeaActions: View {
  let lesson: PracticeDrill.Lesson
  let start: () -> Void
  @Environment(\.practiceHooks) private var hooks

  var body: some View {
    PracticeActionRow {
      LessonLinkButton(lessonId: lesson.id, inBar: true)

      PracticeMainButton(
        title: LocalizedStringResource(
          "Start the questions", table: "Practice"),
        action: start)

      if let askButton = hooks.askButton {
        askButton(.lesson(lesson))
      }
    }
  }
}

struct MistakeAnswerNotes: View {
  let drill: PracticeDrill
  let grade: MistakePracticeGrade
  let notSure: Bool

  init?(drill: PracticeDrill, grade: MistakePracticeGrade, notSure: Bool) {
    guard
      drill.isIdeaFirst || FixedMistakesNote.has(grade)
        || DrillAnswerNotes.has(drill: drill, notSure: notSure, trap: grade.trap)
    else { return nil }
    self.drill = drill
    self.grade = grade
    self.notSure = notSure
  }

  var body: some View {
    DrillAnswerNotes(drill: drill, notSure: notSure, trap: grade.trap)
    FixedMistakesNote(grade: grade)
    if drill.isIdeaFirst, let lesson = drill.lesson {
      VStack(alignment: .leading, spacing: 8) {
        Text(lesson.title).typeStyle(.body.weight(.medium)).accessibilityAddTraits(.isHeader)
        LessonSummaryIdeas(ideas: lesson.ideas)
      }
    }
  }
}

/// What the verdict's "Fixed" mark can't say, for Explain: how many entries one answer fixed, as
/// an answer can fix more than the mistake it replays when others were the same mistake, or why a
/// right answer on the day of the miss fixed none yet.
private struct FixedMistakesNote: View {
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

  static func has(drill: PracticeDrill?, notSure: Bool, trap: String?) -> Bool {
    (notSure && drill?.kind == .noGuessing) || trap != nil
  }

  var body: some View {
    if notSure, drill?.kind == .noGuessing {
      QuestionNote(systemImage: "hand.raised") {
        Text(
          "Good call. Saying you're not sure beats a guess.", tableName: "Practice")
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
