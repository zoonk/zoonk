import SwiftUI

/// What they did, each answer one mark. No score, no prize and nothing to come back for.
struct SchoolLessonEnd: View {
  let title: String
  let completion: LessonPlayerState.Completion
  let finish: () -> Void
  let close: () -> Void

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 32) {
        Text(verbatim: title)
          .typeStyle(.heroTitle)
          .accessibilityAddTraits(.isHeader)

        content
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
    }
    .readableColumn(680)
    .toolbar(removing: .title)
    .bottomBar {
      switch completion.status {
      case .ready:
        Button(action: finish) { Text("Finish", tableName: "Player") }
          .buttonStyle(.mainAction)
      case .failed:
        Button(action: finish) { Text("Try again", tableName: "Player") }
          .buttonStyle(.mainAction)
      case .saving, .saved:
        BusyButton(isBusy: completion.status == .saving, action: close) {
          Text("Done", tableName: "Lesson", comment: "[button] Leaves a finished lesson.")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  @ViewBuilder private var content: some View {
    if completion.status == .failed {
      FailureLine(
        message: LocalizedStringResource("Your lesson isn’t saved yet", table: "Player"))
    } else if let summary = completion.summary {
      AnswerMarks(summary: summary)
    }
  }
}

private struct AnswerMarks: View {
  let summary: LessonCompletionSummary

  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      row(summary.right, symbol: "checkmark", color: Color(.success)) {
        Text(
          "\(summary.right) right answers", tableName: "Lesson",
          comment:
            "How many of a finished lesson’s answers were right, under a check mark for each"
        )
      }
      row(summary.wrong, symbol: "arrow.counterclockwise", color: Color(.warning)) {
        Text(
          "\(summary.wrong) to see again", tableName: "Lesson",
          comment:
            "How many of a finished lesson’s answers weren’t right yet, under a mark for each"
        )
      }
      row(summary.waiting, symbol: "envelope", color: Color(.foreground)) {
        Text(
          "\(summary.waiting) for your teacher", tableName: "Lesson",
          comment:
            "How many written answers at a lesson’s end wait for the teacher to read them, under an envelope for each"
        )
      }
    }
  }

  @ViewBuilder
  private func row(
    _ count: Int, symbol: String, color: Color, @ViewBuilder label: () -> Text
  ) -> some View {
    if count > 0 {
      VStack(alignment: .leading, spacing: 8) {
        FlowLayout(spacing: 6) {
          ForEach(0..<count, id: \.self) { _ in
            Image(systemName: symbol)
              .typeStyle(.note.weight(.bold))
              .foregroundStyle(Color(.background))
              .frame(width: 28, height: 28)
              .background(color, in: .circle)
          }
        }
        .accessibilityHidden(true)

        label()
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}
