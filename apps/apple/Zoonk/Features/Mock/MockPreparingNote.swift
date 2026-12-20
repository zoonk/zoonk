import SwiftUI

/// Main's `MockPreparingNote`: a mock being prepared, over the buttons where Start goes. It follows
/// the run writing the learner's paper, its bar and about how long is left; with nothing writing it
/// (what was written fell short, or the run stopped), the daily preparation goes on with it, so the
/// note says to come back.
struct MockPreparingNote: View {
  let title: LocalizedStringResource
  let goalID: String
  let surface: String
  /// Nil when it can't be read, which counts as a run still starting.
  let read: () async -> MockWriting?
  /// The run says the paper is written: the screen reads itself again, which then offers Start.
  let written: () async -> Bool
  /// Up next's, which waits here as main's does: how the run ended, and lost updates offer
  /// Reconnect. Without it, the note says to come back.
  var ended: ((StopRunEnd) -> Void)?

  @State private var isIdle = false
  @State private var namespace: String?

  var body: some View {
    if isIdle {
      ComeBackWords(title: title).onAppear { ended?(.written) }
    } else {
      GenerationFollower(
        generationID: nil, kind: .mockPaper, namespace: namespace,
        readGenerationID: {
          let writing = await read()
          isIdle = writing?.status == MockWriting.Status.none

          guard let id = writing?.generationId, let stream = writing?.namespace else {
            return nil
          }

          namespace = stream
          return id
        },
        restart: { nil },
        readResult: written,
        content: { run in
          if run.failure == nil {
            MockWritingProgress(title: title, wait: run.wait)
              .measuresWait(
                surface: surface, contentKind: "mockPaper",
                isActive: run.id != nil && !run.wait.isDone && !run.ended,
                goalID: goalID)
          } else if ended != nil, run.failure == .connection {
            GenerationFailureNotice(failure: .connection, act: run.retry)
          } else {
            ComeBackWords(title: title)
              .onAppear { if run.isStopped { ended?(.stopped) } }
          }
        }
      )
    }
  }
}

private struct ComeBackWords: View {
  let title: LocalizedStringResource

  var body: some View {
    GateWords(title: Text(title), line: Text(MockPreparing.line))
  }
}

private struct MockWritingProgress: View {
  let title: LocalizedStringResource
  let wait: GenerationWait

  /// A wide bottom bar's note ends with its buttons, in main's `max-w-sm` column there.
  @Environment(\.multilineTextAlignment) private var textAlignment

  private var endsWithButtons: Bool { textAlignment == .trailing }

  var body: some View {
    VStack(alignment: endsWithButtons ? .trailing : .leading, spacing: 6) {
      Text(title)
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))

      if wait.isDone || wait.visiblePhases.contains(where: \.isReported) {
        GenerationWaitBar(wait: wait)

        TimelineView(.periodic(from: .now, by: 1)) { context in
          Text(line(at: context.date))
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(
      maxWidth: endsWithButtons ? 384 : .infinity, alignment: endsWithButtons ? .trailing : .leading
    )
  }

  /// The step it's on and about how long is left, from the phases' usual durations as the bar is.
  private func line(at date: Date) -> String {
    guard !wait.isDone else {
      // The Mock table's "Done" is a speaking task's.
      return String(
        localized: "mockWritingDone", defaultValue: "Done", table: "Mock",
        comment:
          "[completion-status] The wait for a mock exam's questions is over: they're written.")
    }

    let shown = wait.visiblePhases
    let step = shown.first { $0.state == .working }.map { String(localized: $0.label) }
    let seconds = shown.reduce(0) { $0 + $1.seconds } * (1 - wait.shownShare(at: date))
    let time = MockLabels.duration(minutes: max(1, Int((seconds / 60).rounded(.up))))
    let left = String(localized: "About \(time) left", table: "Mock")

    return [step, left].compactMap(\.self).joinedFacts()
  }
}
