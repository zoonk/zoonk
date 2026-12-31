import SwiftUI

/// Main's `UnwrittenTask`: an exam task before its card is written.
struct UnwrittenExamTask: View {
  let speakingTask: Components.Schemas.SpeakingTaskPreview

  private var task: Components.Schemas.SpeakingPaperTask { speakingTask.task }

  var body: some View {
    Section {
      PageHeader(speakingTaskActivity(task.activity, officialName: task.name))

      AccessibilityStack(spacing: 12) {
        if task.role != .unrecognized {
          CharacterRow(role: task.role)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        Text(speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max))
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }

      if task.prepMinutes > 0 {
        Label(preparation, systemImage: "timer")
          .typeStyle(.note)
      }
    }
    .listRowSeparator(.hidden)

    LastResultSection()
  }

  private var preparation: String {
    if let shared = task.prepShared {
      let time = ExamPrepTimer.duration(minutes: shared.minutes)
      let tasks = shared.tasks.map { String($0) }.formatted(.list(type: .and).locale(.appLanguage))
      return String(
        localized: "\(time) to prepare tasks \(tasks)", table: "Voice",
        comment:
          "Shared preparation time, then the numbers of the tasks it covers."
      )
    }

    return String(
      localized: "\(ExamPrepTimer.duration(minutes: task.prepMinutes)) to prepare",
      table: "Voice",
      comment: "Time the learner gets to prepare before answering a speaking exam task.")
  }
}

func examTaskTitle(_ exam: String, number: Int, of count: Int) -> Text {
  Text(
    "\(exam)\u{00A0}· Task \(number) of \(count)", tableName: "Voice",
    comment: "An exam task's place in its speaking paper")
}

/// The learner's last result of an exam task: its score and the way back to it.
struct LastResult {
  let score: String?
  let open: () -> Void

  init?(_ speakingTask: Components.Schemas.SpeakingTaskPreview, open: @escaping (String) -> Void) {
    guard let last = speakingTask.task.lastTry else { return nil }
    score =
      speakingTask.level == .unrecognized
      ? nil
      : levelScore(atLevel: last.atLevel, rated: last.rated, level: speakingTask.level.rawValue)
    self.open = { open(last.conversationId) }
  }
}

extension EnvironmentValues {
  @Entry var lastResult: LastResult?
}

struct LastResultSection: View {
  @Environment(\.lastResult) private var lastResult

  var body: some View {
    if let lastResult {
      Section {
        Button(action: lastResult.open) {
          ListRow(Text("Last result", tableName: "Voice")) {
            RowSymbol("clock.arrow.circlepath")
          } trailing: {
            if let score = lastResult.score { Text(verbatim: score) }
          }
          .disclosureChevron()
        }
      }
    }
  }
}
