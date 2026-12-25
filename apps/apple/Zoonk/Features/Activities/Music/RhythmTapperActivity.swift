import QuartzCore
import SwiftUI

extension ActivityRenderer {
  static let rhythmTapper = ActivityRenderer(
    template: "rhythmTapper", badge: .always(.tapAlong), grade: Rhythm.grade
  ) { context, fields in
    RhythmTapperCanvas(fields: fields, context: context)
  }
}

/// The device's sound delay for rhythms, kept on the device as main keeps it in the browser:
/// measured once (a number), skipped by the learner (`skipped`), or not asked yet (nothing).
private enum RhythmDeviceDelay {
  static let key = "rhythmDeviceDelay"
  static let skipped = "skipped"
}

/// The answer is the taps with the device's measured delay, which core grades after taking it out.
private struct RhythmTapperCanvas: View {
  @AppStorage(RhythmDeviceDelay.key) private var storedDelay: String?
  @State private var audio = MusicAudio()
  @State private var run = RhythmRun()
  @ActivityState("isCalibrating") private var isCalibrating = false

  let fields: RhythmTapperFields
  let context: ActivityCanvasContext

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    MusicCanvas(audio: audio) {
      if !isChecked,
        isCalibrating || (storedDelay == nil && context.answer?.tapTimesMs == nil && !run.isRunning)
      {
        RhythmCalibrationView(audio: audio) { delayMs in
          storedDelay = String(Int(delayMs))
          isCalibrating = false
        } onSkip: {
          storedDelay = RhythmDeviceDelay.skipped
          isCalibrating = false
        }
      } else {
        RhythmRunView(
          fields: fields, context: context, audio: audio, run: run,
          deviceDelayMs: storedDelay.flatMap(Double.init)
        ) {
          context.setAnswer(nil)
          isCalibrating = true
        }
      }
    }
    .onDisappear { audio.close() }
  }
}

private struct RhythmRunView: View {
  let fields: RhythmTapperFields
  let context: ActivityCanvasContext
  let audio: MusicAudio
  let run: RhythmRun
  let deviceDelayMs: Double?
  let onCalibrate: () -> Void

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    TimelineView(.animation(paused: !run.isRunning)) { _ in
      let now = CACurrentMediaTime()
      let phase = run.phase(at: now)
      let answeredTaps = context.answer?.tapTimesMs
      let taps = phase == .idle || phase == .done ? answeredTaps : nil
      let results = taps.map {
        Rhythm.results(
          beatMs: fields.beatMs, deviceDelayMs: context.answer?.deviceDelayMs,
          expectedMs: fields.tapTimesMs, tapsMs: $0, toleranceMs: Double(fields.toleranceMs))
      }

      VStack(alignment: .leading, spacing: 16) {
        RhythmStatus(
          tempo: fields.tempo, rounds: fields.rounds,
          round: phase == .tapping
            ? run.position(at: now, patternLength: fields.pattern.count).map { $0.round + 1 } : nil)

        RhythmGrid(
          fields: fields, position: run.position(at: now, patternLength: fields.pattern.count),
          results: results?.hits)

        // The count's two lines are held from the start, so a try or a check adds it without moving
        // anything.
        ZStack(alignment: .topLeading) {
          Text(verbatim: "\n").accessibilityHidden(true)

          if let results {
            Text(RhythmFeedback.text(hits: results.hits, extraTaps: results.extraTaps))
          }
        }
        .typeStyle(.body)

        // Checked, the pad and the controls keep their room.
        Group {
          RhythmTapPad(
            isActive: phase == .countIn || phase == .tapping, isCountingIn: phase == .countIn
          ) { time in
            run.tap(at: time, fields: fields)
          }

          RhythmControls(hasTried: taps != nil, onCalibrate: onCalibrate) {
            run.start(.listen, fields: fields, audio: audio) { _ in }
          } onStart: {
            start()
          }
          .opacity(run.isRunning ? 0 : 1)
          .disabled(run.isRunning)
          .accessibilityHidden(run.isRunning)
        }
        .opacity(isChecked ? 0 : 1)
        .disabled(isChecked)
        .accessibilityHidden(isChecked)
      }
      .announcesStatus(
        results.map { RhythmFeedback.text(hits: $0.hits, extraTaps: $0.extraTaps) })
    }
    // A try is the answer, so Check takes the bar once there is one.
    .canvasAction(
      isChecked || context.answer?.tapTimesMs != nil
        ? nil
        : .init(
          title: LocalizedStringResource("Start tapping", table: "ActivitiesMusic"),
          isDisabled: run.isRunning, run: start)
    )
    .onAppear {
      audio.onInterruption = { run.reset() }
    }
    .onDisappear { run.reset() }
  }

  private func start() {
    run.start(.tap, fields: fields, audio: audio) { taps in
      context.setAnswer(
        taps.isEmpty ? nil : .rhythm(tapTimesMs: taps, deviceDelayMs: deviceDelayMs))
    }

    if run.isRunning {
      context.setAnswer(nil)
    }
  }
}

private struct RhythmStatus: View {
  let tempo: Int
  let rounds: Int
  let round: Int?

  var body: some View {
    HStack(spacing: 4) {
      Text(
        "\(tempo) beats a minute", tableName: "ActivitiesMusic",
        comment: "A rhythm's tempo in beats per minute")
      Text(verbatim: "·")

      if let round {
        Text(
          "Round \(round) of \(rounds)", tableName: "ActivitiesMusic",
          comment: "Which round of the rhythm is playing")
      } else {
        Text(
          "\(rounds) rounds", tableName: "ActivitiesMusic",
          comment: "How many times the rhythm repeats")
      }
    }
    .typeStyle(.note)
    .monospacedDigit()
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .combine)
  }
}

private struct RhythmGrid: View {
  @ScaledMetric(relativeTo: .body) private var cellHeight = 32

  let fields: RhythmTapperFields
  let position: RhythmPosition?
  let results: [Rhythm.HitResult]?

  var body: some View {
    let steps = Array(fields.pattern)
    let hitSteps = fields.hitSteps

    VStack(alignment: .leading, spacing: 8) {
      ForEach(0..<fields.rounds, id: \.self) { round in
        HStack(alignment: .bottom, spacing: 2) {
          ForEach(steps.indices, id: \.self) { step in
            if step > 0, step.isMultiple(of: fields.stepsPerBeat) {
              Color.clear.frame(width: 4, height: 1)
            }

            let isHit = steps[step] == "x"
            let index = round * hitSteps.count + (hitSteps.firstIndex(of: step) ?? 0)
            let result = isHit ? results.flatMap { index < $0.count ? $0[index] : nil } : nil

            VStack(spacing: 4) {
              dot(result?.status)

              RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
                .fill(isHit ? Color.vizHighlight : Color(.background))
                .frame(height: cellHeight)
                .overlay {
                  if position == RhythmPosition(round: round, step: step) {
                    RoundedRectangle(cornerRadius: Radius.sm, style: .continuous)
                      .strokeBorder(.primary, lineWidth: 2)
                  }
                }
            }
          }
        }
      }

      HStack(spacing: 2) {
        ForEach(0..<fields.beats, id: \.self) { beat in
          if beat > 0 {
            Color.clear.frame(width: 4, height: 1)
          }

          Text(beat + 1, format: .number)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }

      ViewThatFits(in: .horizontal) {
        HStack(spacing: 16) { legend }
        VStack(alignment: .leading, spacing: 4) { legend }
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "A rhythm of \(fields.pattern.count) steps with a beat every \(fields.stepsPerBeat). Tap on steps \(hitSteps.map { String($0 + 1) }.joined(separator: ", ")), over a click on every beat.",
        tableName: "ActivitiesMusic", comment: "VoiceOver description of a rhythm's grid"))
  }

  @ViewBuilder
  private func dot(_ status: Rhythm.TapStatus?) -> some View {
    switch status {
    case .onTime:
      Circle().fill(.success).frame(width: 8, height: 8)
    case .early, .late:
      Circle().fill(.warning).frame(width: 8, height: 8)
    case .missed:
      Circle().strokeBorder(.destructive, lineWidth: 2).frame(width: 8, height: 8)
    case nil:
      Color.clear.frame(width: 8, height: 8)
    }
  }

  @ViewBuilder
  private var legend: some View {
    Label {
      Text(
        "Rhythm hits", tableName: "ActivitiesMusic")
    } icon: {
      RoundedRectangle(cornerRadius: 3).fill(.vizHighlight).frame(width: 10, height: 10)
    }

    Label {
      Text(
        "On time", tableName: "ActivitiesMusic")
    } icon: {
      Circle().fill(.success).frame(width: 10, height: 10)
    }

    Label {
      Text(
        "Early or late", tableName: "ActivitiesMusic"
      )
    } icon: {
      Circle().fill(.warning).frame(width: 10, height: 10)
    }
  }
}

private struct RhythmControls: View {
  let hasTried: Bool
  let onCalibrate: () -> Void
  let onListen: () -> Void
  let onStart: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ViewThatFits(in: .horizontal) {
        HStack { buttons }
        VStack(alignment: .leading) { buttons }
      }

      Button(action: onCalibrate) {
        Label {
          Text(
            "Check the sound delay again", tableName: "ActivitiesMusic")
        } icon: {
          Image(systemName: "timer")
        }
      }
      .buttonStyle(.borderless)
      .typeStyle(.body)
    }
  }

  @ViewBuilder
  private var buttons: some View {
    Button(action: onListen) {
      Label {
        Text("Listen first", tableName: "ActivitiesMusic")
      } icon: {
        Image(systemName: "headphones")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)

    if hasTried {
      Button(action: onStart) {
        Label {
          Text(
            "Try again", tableName: "ActivitiesMusic")
        } icon: {
          Image(systemName: "arrow.counterclockwise")
        }
      }
      .buttonStyle(.outline)
      .controlSize(.large)
    }
  }
}

private enum RhythmFeedback {
  static func text(hits: [Rhythm.HitResult], extraTaps: Int) -> String {
    let onTime = hits.filter { $0.status == .onTime }.count
    let extra =
      extraTaps > 0
      ? String(
        localized: "\(extraTaps) extra taps.", table: "ActivitiesMusic",
        locale: .appLanguage,
        comment: "Rhythm result: the learner's taps on the screen that matched no beat")
      : nil

    return [
      String(
        localized: "\(onTime) of \(hits.count) taps on time.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "How many of the rhythm's taps were on time"),
      Rhythm.worstHit(hits).flatMap { detail($0.hit, tap: $0.index + 1) },
      extra,
    ].compactMap(\.self).joinedSentences()
  }

  private static func detail(_ hit: Rhythm.HitResult, tap: Int) -> String? {
    let ms = Int(abs(hit.offsetMs ?? 0))

    switch hit.status {
    case .early:
      return String(
        localized: "Tap \(tap) came \(ms) ms early.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "A tap is one beat the learner taps in a rhythm activity.")
    case .late:
      return String(
        localized: "Tap \(tap) came \(ms) ms late.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "A tap is one beat the learner taps in a rhythm activity.")
    case .missed:
      return String(
        localized: "Tap \(tap) was missed.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "A tap is one beat the learner taps in a rhythm activity.")
    case .onTime:
      return nil
    }
  }
}

/// The delay the device adds (Bluetooth headphones add up to half a second) is taken out of every
/// rhythm after.
private struct RhythmCalibrationView: View {
  @State private var calibration = RhythmCalibration()

  let audio: MusicAudio
  let onDone: (Double) -> Void
  let onSkip: () -> Void

  var body: some View {
    TimelineView(.animation(paused: !calibration.isRunning)) { _ in
      let phase = calibration.phase(at: CACurrentMediaTime())

      VStack(alignment: .leading, spacing: 16) {
        VStack(alignment: .leading, spacing: 4) {
          Text(
            "Set up your sound", tableName: "ActivitiesMusic"
          )
          .typeStyle(.body.weight(.semibold))
          .accessibilityAddTraits(.isHeader)

          Text(status(phase))
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }

        RhythmTapPad(isActive: calibration.isRunning, isCountingIn: phase == .countIn) { time in
          calibration.tap(at: time)
        }

        let isDone = calibration.isRunning || delay(phase) != nil
        Button(action: onSkip) {
          Text(
            "Skip for now", tableName: "ActivitiesMusic")
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .controlSize(.large)
        .opacity(isDone ? 0 : 1)
        .disabled(isDone)
        .accessibilityHidden(isDone)
      }
      // The set-up comes before anything can be checked, so its action is the bar's.
      .canvasAction(action(phase))
      // Only the reading: speech over the clicks would throw off the taps it times.
      .announcesStatus(reading(phase))
    }
    .onAppear {
      audio.onInterruption = { calibration.cancel() }
    }
    .onDisappear { calibration.cancel() }
  }

  private func delay(_ phase: RhythmCalibration.Phase) -> Double? {
    if case .done(let delay) = phase { delay } else { nil }
  }

  private func action(_ phase: RhythmCalibration.Phase) -> CanvasAction.Press {
    if let delay = delay(phase) {
      return .init(title: LocalizedStringResource("Continue", table: "ActivitiesMusic")) {
        onDone(delay)
      }
    }
    let title =
      if case .done = phase {
        LocalizedStringResource("Try again", table: "ActivitiesMusic")
      } else {
        LocalizedStringResource("Start the beat", table: "ActivitiesMusic")
      }
    return .init(title: title, isDisabled: calibration.isRunning) {
      calibration.start(audio: audio)
    }
  }

  private func reading(_ phase: RhythmCalibration.Phase) -> String? {
    if case .done = phase { status(phase) } else { nil }
  }

  private func status(_ phase: RhythmCalibration.Phase) -> String {
    switch phase {
    case .countIn:
      String(
        localized: "Listen to the clicks…", table: "ActivitiesMusic")
    case .tapping(let click):
      String(
        localized:
          "Tap with each click · \(min(click, Rhythm.calibrationClicks)) of \(Rhythm.calibrationClicks)",
        table: "ActivitiesMusic", locale: .appLanguage)
    case .done(nil):
      String(
        localized:
          "We couldn’t match enough taps to the clicks. Try again, tapping with each one.",
        table: "ActivitiesMusic")
    case .done:
      String(
        localized: "All set.", table: "ActivitiesMusic")
    case .idle:
      String(
        localized: "Start the beat, then tap along", table: "ActivitiesMusic")
    }
  }
}
