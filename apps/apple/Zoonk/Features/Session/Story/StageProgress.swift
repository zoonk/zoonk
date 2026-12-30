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
  /// What the percent is a share of. An exam's says so, or it would read as a score, and a language's
  /// names the level. Any other goal can be named by an order ("Understand the stock market"), so its
  /// name stays out of the sentence.
  enum Whole {
    case exam(String)
    case level(String)
    case goal
  }

  let number: Int
  let road: StudyRoad
  let before: Double
  let after: Double
  let whole: Whole

  private let stage = StageWidth()
  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.legibilityWeight) private var legibility

  private func goalLine(_ percent: String) -> AttributedString {
    let sentence =
      switch whole {
      case .exam(let name):
        LocalizedStringResource(
          "\(percent) of \(name) studied", table: "Session",
          comment:
            "At a stage’s end, the share of the exam plan studied, such as “14.5% of ENEM 2027 studied”. The percentage is drawn large."
        )
      case .level(let level):
        LocalizedStringResource(
          "\(percent) of \(level) done", table: "Session",
          comment:
            "At a stage’s end, the share of a language level completed, such as “26% of A1 done”. The percentage is drawn large."
        )
      case .goal:
        LocalizedStringResource(
          "\(percent) of your goal", table: "Session",
          comment:
            "At a stage’s end, the share of the goal completed, such as “43% of your goal”. The percentage is drawn large."
        )
      }
    var options = AttributedString.LocalizationOptions()
    options.applyReplacementIndexAttribute = true
    var line = AttributedString(localized: sentence, options: options)
    for (index, range) in line.runs[\.replacementIndex] where index == 1 {
      line[range].font = Font(stage.smallReadout.uiFont(size, legibility: legibility))
        .monospacedDigit()
      line[range].foregroundColor = .successText
    }
    return line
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
        ), objectSpeaks: true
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
    let decimals = scales.firstIndex { steps(before, $0) != steps(after, $0) } ?? 0
    let scale = scales[decimals]
    let from = steps(before, scale)
    let to = steps(after, scale)
    let value = (from + ((to - from) * progress).rounded()) / scale
    let format = FloatingPointFormatStyle<Double>.Percent.share().precision(
      .fractionLength(decimals))
    return Text(goalLine(value.formatted(format)))
      .stageLabel()
      .foregroundStyle(.mutedForeground)
      .multilineTextAlignment(.center)
      .accessibilityLabel(Text(goalLine((to / scale).formatted(format))))
  }
}
