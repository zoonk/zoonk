import SwiftUI

/// What the learner already knows, folded: the question and their text. Then where past answers are
/// (main's `WritingClosingRows`).
struct WritingClosingSection: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans

  let grade: WritingResult
  let prompt: WritingPrompt
  let text: String
  let question: WritingQuestion?
  let goalId: String?
  let isFresh: Bool
  @Binding var opened: Set<String>

  /// A mock folds each of its answers on its own.
  private var questionRow: String { "question-\(prompt.taskKey)" }
  private var textRow: String { "text-\(prompt.taskKey)" }

  var body: some View {
    Section {
      if let question {
        FoldRow(isUnfolded: $opened.contains(questionRow)) {
          ListRow(
            Text(
              "Question", tableName: "Essay",
              comment: "[writing-prompt] Opens the prompt the learner is writing an essay about."))
        }

        if opened.contains(questionRow) {
          WritingQuestionText(question: question)
            .listRowSeparator(.hidden, edges: .top)
        }
      }

      FoldRow(isUnfolded: $opened.contains(textRow)) {
        ListRow(Text("Your text", tableName: "Essay")) {
          EmptyView()
        } trailing: {
          Text(lineCount)
        }
      }

      if opened.contains(textRow) {
        WritingMarkedText(grade: grade, lines: prompt.lines, text: text)
          .listRowSeparator(.hidden, edges: .top)
      }

      // The plan's pages show one goal at a time (main's `getAnswersHref`).
      if let goalId, goalId == learner.summary.value?.shownGoal?.id {
        Button {
          openAnswers(goalId: goalId)
        } label: {
          ListRow(
            Text("Your answers", tableName: "Plan"),
            description: isFresh
              ? Text(
                "This feedback is saved here. Write again any time.", tableName: "Essay",
                comment:
                  "Under \"Your answers\", the row at the end of a written answer's result that opens the page with past answers."
              ) : nil
          )
          .disclosureChevron()
        }
      }
    }
    .sectionSeparator(.visible, edges: .top)
  }

  /// By the subject's own key when the plan is here, so a page already open beneath is the one shown.
  private func openAnswers(goalId: String) {
    let subject = plans.syllabus(goalId: goalId).value?.subject(named: prompt.taskKey)
    router.open(.subject(subjectKey: subject?.key ?? prompt.taskKey))
  }

  /// The server's count, against the question's limit when it has one; older results leave it to
  /// this device.
  private var lineCount: String {
    let lines =
      grade.estimatedLines
      ?? WritingLines.estimate(text, charactersPerLine: prompt.charactersPerLine)

    guard let limit = prompt.lines else {
      return String(
        localized: "about \(lines) lines", table: "Essay",
        comment: "An answer's estimated handwritten lines")
    }

    return String(localized: "about \(lines) of \(limit) lines", table: "Essay")
  }
}

/// A written question in one block: its support text, then what to write.
struct WritingQuestionText: View {
  let question: WritingQuestion

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let context = question.context, !context.isEmpty {
        SectionTitle(Text("Support text", tableName: "Essay"))
        QuotedPassage(context, isItalic: false)
          .padding(.bottom, 12)
      }

      SectionTitle(Text("What to write", tableName: "Essay"))
      LessonTextBlocks(question.text)
        .typeStyle(.reading)
    }
  }
}

extension GoalSyllabus {
  /// A subject by its key, or by a task of its written test: a written answer keeps its task's key
  /// (main's `findSubjectPage`).
  func subject(named name: String) -> SyllabusSubject? {
    subjects.first { $0.key == name }
      ?? subjects.first { subject in
        writtenPractice?.subject(for: subject)?.points.tasks.contains { $0.key == name } == true
      }
  }
}
