import QuartzCore
import SwiftUI

extension ActivityRenderer {
  static let rhythmTapper = ActivityRenderer(
    template: "rhythmTapper", saysMiss: true, grade: Rhythm.grade
  ) { context, fields in
    if context.preview {
      ShownRhythm(fields: fields, context: context)
    } else {
      TappedRhythm(fields: fields, context: context)
    }
  }
}

/// The rhythm to hear, each of its hits lighting as it sounds.
private struct ShownRhythm: View {
  @State private var audio = MusicAudio()
  @State private var run = RhythmRun()
  @State private var isHeard = false

  let fields: RhythmTapperFields
  let context: ActivityCanvasContext

  var body: some View {
    MusicCanvas(audio: audio) {
      RhythmStage(fields: fields, run: run, rounds: 1, results: nil)
    }
    .toolShown(
      context, action: .listen(isBusy: run.isRunning), isOver: isHeard && !run.isRunning,
      said: .init(
        tone: .neutral,
        word: String(
          localized: "\(fields.hitSteps.count) taps", table: "ActivitiesMusic",
          locale: .appLanguage,
          comment: "How many times a rhythm is tapped, once the learner has heard it."),
        line: nil), press: listen
    )
    .modifier(EndsWithTheScreen(audio: audio, run: run))
  }

  private func listen() {
    run.start(.listen, fields: fields, audio: audio) { _ in isHeard = true }
  }
}

/// A rhythm to tap over a click. A round starts from the bar, and when it ends each tap lands on
/// the grid where it was heard, so the learner sees which came early or late.
private struct TappedRhythm: View {
  @State private var audio = MusicAudio()
  @State private var run = RhythmRun()

  let fields: RhythmTapperFields
  let context: ActivityCanvasContext

  private var results: (hits: [Rhythm.HitResult], extraTaps: Int)? {
    guard !run.isRunning, let taps = context.answer?.tapTimesMs else { return nil }

    return Rhythm.results(
      beatMs: fields.beatMs, deviceDelayMs: context.answer?.deviceDelayMs,
      expectedMs: fields.tapTimesMs, tapsMs: taps, toleranceMs: Double(fields.toleranceMs))
  }

  private var isAnswering: Bool { !context.phase.isChecked }

  var body: some View {
    MusicCanvas(audio: audio) {
      VStack(alignment: .leading, spacing: 16) {
        RhythmStage(fields: fields, run: run, rounds: fields.rounds, results: results?.hits)

        TimelineView(.animation(minimumInterval: 0.05, paused: !run.isRunning)) { _ in
          let phase = run.phase(at: CACurrentMediaTime())

          RhythmTapPad(
            isActive: isAnswering && (phase == .countIn || phase == .tapping),
            isCountingIn: phase == .countIn
          ) { time in
            run.tap(at: time, fields: fields)
          }
        }
      }
    }
    .toolAction(
      isAnswering
        ? .init(
          title: LocalizedStringResource("Start tapping", table: "ActivitiesMusic"),
          plays: true, isDisabled: run.isRunning) : nil, press: startTapping
    )
    .toolSound(isAnswering && !run.isRunning) {
      run.start(.listen, fields: fields, audio: audio) { _ in }
    }
    .toolSaid(
      context.missed
        ? results.map { RhythmWords.said($0.hits, extraTaps: $0.extraTaps) } : nil
    )
    .modifier(EndsWithTheScreen(audio: audio, run: run))
  }

  private func startTapping() {
    run.start(.tap, fields: fields, audio: audio) { taps in
      if !taps.isEmpty { context.complete(.rhythm(tapTimesMs: taps)) }
    }

    if run.isRunning { context.setAnswer(nil) }
  }
}

private struct EndsWithTheScreen: ViewModifier {
  let audio: MusicAudio
  let run: RhythmRun

  func body(content: Content) -> some View {
    content
      .onAppear { audio.onInterruption = { run.reset() } }
      .onDisappear {
        run.reset()
        audio.close()
      }
  }
}

/// What the taps did, in words: how many were on the beat, and the one furthest from it.
private enum RhythmWords {
  static func said(_ hits: [Rhythm.HitResult], extraTaps: Int) -> ToolInBar.Said {
    let onTime = hits.filter { $0.status == .onTime }.count

    return .init(
      word: String(
        localized: "\(onTime) of \(hits.count) taps on time.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "How many of the rhythm's taps were on time"),
      text: Rhythm.worstHit(hits).map { line($0.hit.status, tap: $0.index + 1) } ?? extra(extraTaps)
    )
  }

  /// With every beat on time, what's wrong is a tap where there was none.
  private static func extra(_ count: Int) -> String {
    String(
      localized: "\(count) extra taps.", table: "ActivitiesMusic", locale: .appLanguage,
      comment: "Rhythm result: the learner's taps on the screen that matched no beat")
  }

  private static func line(_ status: Rhythm.TapStatus, tap: Int) -> String? {
    switch status {
    case .early:
      String(
        localized: "Tap \(tap) came early. Wait a little longer before it.",
        table: "ActivitiesMusic", locale: .appLanguage,
        comment: "A tap is one beat the learner taps in a rhythm activity.")
    case .late:
      String(
        localized: "Tap \(tap) came late. Go a little sooner.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "A tap is one beat the learner taps in a rhythm activity.")
    case .missed:
      String(
        localized: "Tap \(tap) was missed.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "A tap is one beat the learner taps in a rhythm activity.")
    case .onTime:
      nil
    }
  }
}

/// The grid with the step being heard lit on it.
private struct RhythmStage: View {
  let fields: RhythmTapperFields
  let run: RhythmRun
  let rounds: Int
  let results: [Rhythm.HitResult]?

  var body: some View {
    TimelineView(.animation(paused: !run.isRunning)) { _ in
      RhythmGrid(
        fields: fields, rounds: rounds,
        position: run.position(at: CACurrentMediaTime(), patternLength: fields.pattern.count),
        results: results)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "A rhythm of \(fields.pattern.count) steps with a beat every \(fields.stepsPerBeat). Tap on steps \(fields.hitSteps.map { String($0 + 1) }.joined(separator: ", ")), over a click on every beat.",
        tableName: "ActivitiesMusic", comment: "VoiceOver description of a rhythm's grid"))
  }
}

private struct RhythmGrid: View {
  @ScaledMetric(relativeTo: .body) private var tallest = 32

  let fields: RhythmTapperFields
  let rounds: Int
  let position: RhythmPosition?
  let results: [Rhythm.HitResult]?

  private static let dot = 10.0

  var body: some View {
    let steps = Array(fields.pattern)
    let hitSteps = fields.hitSteps

    VStack(alignment: .leading, spacing: 8) {
      ForEach(0..<rounds, id: \.self) { round in
        row { step in
          let isHit = steps[step] == "x"
          let index = round * hitSteps.count + (hitSteps.firstIndex(of: step) ?? 0)
          let result = isHit ? results.flatMap { index < $0.count ? $0[index] : nil } : nil

          VStack(spacing: 4) {
            dot(result?.status)
            square(isHit: isHit, isPlaying: position == RhythmPosition(round: round, step: step))
          }
        }
      }

      row { step in
        // A number is wider than its step, so it's drawn over the room of the ones after it.
        Color.clear
          .frame(height: 0)
          .frame(maxWidth: .infinity)
          .overlay {
            if step.isMultiple(of: fields.stepsPerBeat) {
              Text(step / fields.stepsPerBeat + 1, format: .number)
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
                .fixedSize()
            }
          }
      }
      .padding(.vertical, 8)
    }
  }

  private func row(@ViewBuilder _ content: @escaping (Int) -> some View) -> some View {
    HStack(alignment: .bottom, spacing: 2) {
      ForEach(0..<fields.pattern.count, id: \.self) { step in
        if step > 0, step.isMultiple(of: fields.stepsPerBeat) {
          Color.clear.frame(width: 4, height: 1)
        }

        content(step)
      }
    }
  }

  private func square(isHit: Bool, isPlaying: Bool) -> some View {
    let shape = RoundedRectangle(cornerRadius: 4, style: .continuous)

    return
      shape
      .fill(isHit ? Color.vizAccent : Color(.foreground).opacity(0.1))
      .aspectRatio(1, contentMode: .fit)
      .frame(maxWidth: .infinity, maxHeight: tallest)
      .overlay {
        if isPlaying {
          shape.stroke(Color(.foreground), lineWidth: 2)
        }
      }
  }

  /// An early tap sits before its square and a late one after it.
  private func dot(_ status: Rhythm.TapStatus?) -> some View {
    Group {
      switch status {
      case .onTime: Circle().fill(.success)
      case .early, .late: Circle().fill(.warning)
      case .missed: Circle().strokeBorder(.destructive, lineWidth: 2)
      case nil: Color.clear
      }
    }
    .frame(width: Self.dot, height: Self.dot)
    .offset(x: status == .early ? -Self.dot * 0.9 : status == .late ? Self.dot * 0.9 : 0)
  }
}
