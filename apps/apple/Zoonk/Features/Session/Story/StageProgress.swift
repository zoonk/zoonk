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
  let goal: String
  var exam = false

  private var goalLine: String {
    if exam {
      return String(
        localized: "of \(goal) studied", table: "Session",
        comment: "After the percent of the exam plan studied, such as 14.5% of ENEM 2027 studied.")
    }
    return String(
      localized: "of \(goal)", table: "Session",
      comment:
        "After a percent, the course or language level it measures, such as 43% of Photography.")
  }

  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.listRowGutter) private var gutter
  @State private var started: Date?
  @State private var finished = false

  private var plays: Bool { celebrates && !reduceMotion && !finished }
  private var ahead: Bool {
    switch road.current {
    case .stage(let current), .closer(let current): current < number
    case .flag: false
    }
  }
  private var landing: TimeInterval { ahead ? 0 : 2.5 * .beat }
  private var duration: TimeInterval { landing + .fill }

  var body: some View {
    TimelineView(.animation(paused: !plays || started == nil)) { timeline in
      let elapsed = plays ? started.map { timeline.date.timeIntervalSince($0) } ?? 0 : duration
      let progress =
        elapsed >= landing
        ? 1
        : ActEase.swing.value(
          at: (elapsed * CharacterAct<BuddyExpression>.framesPerSecond - 5) / 10)
      let count = elapsed >= duration ? 1 : ActEase.out.value(at: (elapsed - landing) / .fill)
      Stage(
        title: LocalizedStringResource(
          "Stage \(number) complete", table: "Session", locale: .appLanguage,
          comment:
            "The learner finished one of the numbered parts of their plan."
        )
      ) {
        StageRoad(
          road: road,
          arrival: .init(from: number, progress: progress, landed: ahead ? count : nil)
        )
        .padding(.horizontal, -gutter)
      } readouts: {
        if after >= 0.01 { share(count) }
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
    func steps(_ share: Double, _ total: Double) -> Double {
      share < 1 ? min(total - 1, (share * total).rounded()) : total
    }
    let scales = [100.0, 1000.0, 10000.0]
    let decimals = scales.firstIndex { steps(before, $0) != steps(after, $0) } ?? 2
    let scale = scales[decimals]
    let from = steps(before, scale)
    let to = steps(after, scale)
    let value = (from + ((to - from) * progress).rounded()) / scale
    let format = FloatingPointFormatStyle<Double>.Percent.share().precision(
      .fractionLength(decimals))
    return FlowLayout(spacing: 6, rowAlignment: .center) {
      Text(to / scale, format: format)
        .hidden()
        .overlay {
          Text(value, format: format)
            .fixedSize()
        }
        .stageSmallReadoutStyle()
        .foregroundStyle(.successText)
      Text(verbatim: goalLine)
        .stageLabel()
        .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "\((to / scale).formatted(format)) \(goalLine)"))
  }
}
