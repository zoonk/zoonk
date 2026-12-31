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
      }

      if task.prepMinutes > 0 {
        Label(preparation, systemImage: "timer")
          .typeStyle(.note)
      }

      if !task.criteria.isEmpty {
        Text(
          speakingRatedOn(
            task.criteria.map { speakingCriterionName($0.key, officialName: $0.name) })
        )
        .foregroundStyle(.mutedForeground)
      }
    }
    .listRowSeparator(.hidden)

    LastTrySection()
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

/// How the learner's last try of an exam task went, with the way back to its result.
struct LastTry {
  let words: String
  let open: () -> Void

  init?(_ speakingTask: Components.Schemas.SpeakingTaskPreview, open: @escaping (String) -> Void) {
    guard let last = speakingTask.task.lastTry,
      last.rated == 0 || speakingTask.level != .unrecognized
    else { return nil }
    words = Self.words(last, level: speakingTask.level.rawValue)
    self.open = { open(last.conversationId) }
  }

  private static func words(
    _ lastTry: Components.Schemas.SpeakingPaperTask.LastTryPayload, level: String
  ) -> String {
    if lastTry.rated == 0 {
      return String(
        localized: "Last try: no estimate", table: "Voice")
    }

    if lastTry.atLevel > 0 {
      return String(
        localized: "Last try: at \(level) on \(lastTry.atLevel) of \(lastTry.rated) criteria",
        table: "Voice", locale: .appLanguage)
    }

    return lastTry.nearLevel > 0
      ? String(
        localized: "Last try: near \(level) on \(lastTry.nearLevel) of \(lastTry.rated) criteria",
        table: "Voice",
        locale: .appLanguage)
      : String(
        localized: "Last try: below \(level)", table: "Voice")
  }
}

extension EnvironmentValues {
  @Entry var lastTry: LastTry?
}

struct LastTrySection: View {
  @Environment(\.lastTry) private var lastTry

  var body: some View {
    if let lastTry {
      Section {
        Button(action: lastTry.open) {
          ListRow(lastTry.words) { RowSymbol("clock.arrow.circlepath") }.disclosureChevron()
        }
      }
    }
  }
}
