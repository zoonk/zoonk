import SwiftUI

struct LessonDoneStage: View {
  let number: Int
  let lessons: [StopsLine.Stop]
  let lessonsDone: Int
  let brainPower: Int

  @Environment(\.celebrates) private var celebrates

  var body: some View {
    let title = AttributedString(
      localized: "**\(lessonsDone)** lessons done", table: "Session",
      comment:
        "What the learner just finished: the number in bold is drawn large, with the words small under it, like “3 lessons done”."
    )
    let count = lessons.count { $0.mark == .done || $0.mark == .known }

    Stage(title: String(title.characters), objectSpeaks: true) {
      VStack(spacing: 24) {
        Text(verbatim: PathStage.name(number))
          .stageSmallLabel()
          .foregroundStyle(.mutedForeground)
        StopsLine(
          stops: lessons, size: .large,
          label: Text(
            "\(count) of \(lessons.count) done", tableName: "Session",
            comment: "[session-progress] How far the learner is in a few lessons and their practice"
          ),
          arrives: celebrates)
      }
      .frame(maxWidth: 480)
    } readouts: {
      if brainPower > 0 {
        StageReadouts {
          StageBrainPower(points: brainPower, isSmall: true)
        }
      }
    }
  }
}

struct StageEnd: View {
  let number: Int
  let road: StudyRoad
  let before: Double
  let after: Double
  let goalLine: String

  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.listRowGutter) private var gutter
  @State private var started: Date?
  @State private var finished = false

  private var plays: Bool { celebrates && !reduceMotion && !finished }
  private var duration: TimeInterval { .settle + .fill }

  var body: some View {
    TimelineView(.animation(paused: !plays || started == nil)) { timeline in
      let elapsed = plays ? started.map { timeline.date.timeIntervalSince($0) } ?? 0 : duration
      let progress =
        elapsed >= .settle
        ? 1 : ActEase.swing.value(at: (elapsed - .stagger) / (.settle - .stagger))
      let count = elapsed >= duration ? 1 : ActEase.out.value(at: (elapsed - .settle) / .fill)
      Stage(
        title: LocalizedStringResource(
          "Stage \(number) complete", table: "Session", locale: .appLanguage,
          comment:
            "The learner finished one of the numbered parts of their plan, each about ten lessons long."
        )
      ) {
        StageRoad(road: road, arrival: .init(from: number, progress: progress))
          .padding(.horizontal, -gutter)
      } readouts: {
        share(count)
      }
    }
    .task {
      guard plays else {
        finished = true
        return
      }
      started = .now
      try? await Task.sleep(for: .seconds(duration))
      finished = true
    }
  }

  private func share(_ progress: Double) -> some View {
    let close =
      (before * 100).rounded(.down) == (after * 100).rounded(.down)
      || before.formatted(.share()) == after.formatted(.share())
    let format = FloatingPointFormatStyle<Double>.Percent.share().precision(
      .fractionLength(close ? 1 : 0))
    return FlowLayout(spacing: 6, rowAlignment: .center) {
      Text(after, format: format)
        .hidden()
        .overlay {
          Text(before + (after - before) * progress, format: format)
            .fixedSize()
        }
        .stageSmallReadoutStyle()
        .foregroundStyle(.successText)
      Text(verbatim: goalLine)
        .stageLabel()
        .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "\(after.formatted(format)) \(goalLine)"))
  }
}
