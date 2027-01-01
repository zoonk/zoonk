import SwiftUI

struct SpeakingPaperSection: View {
  @Environment(AppRouter.self) private var router

  let paper: Components.Schemas.SpeakingPaper
  let goalId: String
  /// The exam's own name where the page is about its speaking; else "Speaking exam", with the name beside it.
  var title: Text?

  var body: some View {
    Section {
      if paper.access == .callsPaused {
        CallsPaused()
      }

      ForEach(Array(paper.tasks.enumerated()), id: \.element.key) { index, task in
        Button {
          router.open(.call(.examSpeaking(goalId: goalId, task: task.key)))
        } label: {
          ListRow(speakingTaskActivity(task.activity, officialName: task.name)) {
            Text(index + 1, format: .number)
              .typeStyle(.rowTitle.weight(.regular))
              .monospacedDigit()
          } trailing: {
            Text(speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max))
          }
          .disclosureChevron()
        }
      }
    } header: {
      SectionTitle(title ?? Text(SpeakingExamScreen.title)) {
        if title == nil { Text(paper.title) }
      }
    } footer: {
      SectionFooter {
        if let source = URL(string: paper.source) {
          Link(destination: source) {
            Text("Official format", tableName: "Voice")
              .softLink()
          }
        }
      }
    }
  }
}

struct CallsPaused: View {
  static let title = LocalizedStringResource("Calls are paused", table: "Voice")
  static let line = LocalizedStringResource(
    "It’s the same for everyone right now. Try again later.", table: "Voice",
    comment:
      "Under the title \"Calls are paused\": the pause applies to every learner, not only this one."
  )

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Image(systemName: "pause.circle")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        Text(Self.title)
          .typeStyle(.rowTitle)
        Text(Self.line)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .accessibilityElement(children: .combine)
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(16)
    .panel()
    .layoutBlock(.card)
    .listRowBackground(Color.clear)
    .listRowSeparator(.hidden)
  }
}
