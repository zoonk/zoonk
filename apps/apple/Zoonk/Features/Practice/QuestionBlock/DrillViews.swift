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
    case .readCarefully, .reteach, .retry:
      nil
    case .spotTheTrap:
      LocalizedStringResource(
        "There’s a trap in here. Find it before you answer.", table: "Practice")
    case .noGuessing:
      LocalizedStringResource(
        "Only answer when you’re sure. Saying you’re not sure is fine.", table: "Practice")
    }
  }
}

/// The whole lesson a tap away; the drill waits where it is.
private let goOverLesson = LocalizedStringResource("Go over the lesson", table: "Practice")

struct DrillNoteView: View {
  let drill: PracticeDrill
  @Environment(\.practiceHooks) private var hooks

  var body: some View {
    if drill.kind == .reteach, let lesson = drill.lesson {
      Button {
        hooks.navigate(.lesson(lessonId: lesson.id))
      } label: {
        Text(goOverLesson)
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    } else if let line = drill.line {
      PracticeCallout(systemImage: drill.kind.systemImage) {
        Text(line).typeWeight(.medium)
      }
    }
  }
}

/// A content gap's idea on a screen of its own before its questions (main's `DrillIdeas`): how many
/// it brings back, the lesson's title, then the idea in large text, or a list when it has several.
struct DrillIdeaView: View {
  @Environment(\.isWideBar) private var isWide

  let lesson: PracticeDrill.Lesson
  var count = 0

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      if count > 0 { RedoCount(count: count) }

      Text(withSigns: lesson.title)
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)
        .practiceFocus(.idea)

      if lesson.ideas.count == 1, let idea = lesson.ideas.first {
        LessonRichText(idea)
          .typeStyle(isWide ? .wideIdea : .idea)
      } else {
        LessonSummaryIdeas(ideas: lesson.ideas)
      }

      if let rule = lesson.rule { RuleContrast(contrast: rule.contrast) }
    }
  }
}

extension TypeStyle {
  /// Main's `text-xl leading-8`, then `lg:text-2xl lg:leading-9`.
  fileprivate static let idea = TypeStyle(
    size: 20, relativeTo: .title3, weight: .regular, lineHeight: 1.6)
  fileprivate static let wideIdea = TypeStyle(
    size: 24, relativeTo: .title2, weight: .regular, lineHeight: 1.5)
}

/// The questions an idea brings back, one mark each while they fit on a line, and their count.
private struct RedoCount: View {
  private static let mostMarks = 5
  private static let markSize: CGFloat = 44

  let count: Int

  var body: some View {
    FlowLayout(spacing: 16, rowSpacing: 8) {
      if count <= Self.mostMarks {
        HStack(spacing: 8) {
          ForEach(0..<count, id: \.self) { _ in
            Image(systemName: "xmark")
              .fontWeight(.semibold)
              .foregroundStyle(.destructiveText)
              .frame(width: Self.markSize, height: Self.markSize)
              .background(Color.destructive.opacity(0.09), in: .rect(cornerRadius: Radius.xl))
              .overlay {
                RoundedRectangle(cornerRadius: Radius.xl)
                  .strokeBorder(Color.destructive.opacity(0.4))
              }
          }
        }
        .accessibilityHidden(true)
      }

      BigQuantity(
        String(
          localized: "\(count) questions to redo", table: "Practice",
          comment: "Over a missed idea's lesson, before its questions come back."))
    }
  }
}

private struct DrillLessonIdeas: View {
  let lesson: PracticeDrill.Lesson

  var body: some View {
    if let rule = lesson.rule {
      ForEach(lesson.ideas, id: \.self) { LessonTextBlocks($0) }
      RuleContrast(contrast: rule.contrast)
    } else {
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
      PracticeSecondaryButton(title: goOverLesson, icon: .lesson) {
        hooks.navigate(.lesson(lessonId: lesson.id))
      }

      PracticeMainButton(
        title: LocalizedStringResource(
          "Start", table: "Practice", comment: "[start-button] Starts the practice questions."),
        action: start
      )
      .practiceFocus(.start)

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
        Text(withSigns: lesson.title).typeStyle(.body.weight(.medium)).accessibilityAddTraits(
          .isHeader)
        DrillLessonIdeas(lesson: lesson)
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
        Text("\(count) mistakes fixed", tableName: "Session")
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
      Text("Good call. Saying you’re not sure beats a guess.", tableName: "Practice")
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }

    if let trap {
      FeedbackLine(
        message: LocalizedStringResource(
          "The trap: \(placeholder: .object)", table: "Practice",
          comment: "The misconception a trap drill's wrong answer fell for."),
        value: LessonRichText.typeset(trap)
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    }
  }
}
