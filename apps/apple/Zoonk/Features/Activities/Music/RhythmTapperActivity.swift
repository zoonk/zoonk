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

        // The count sits under the grid in room held from the start, so a try or a check adds it
        // without moving anything.
        Group {
          if let results {
            RhythmFeedback(hits: results.hits, extraTaps: results.extraTaps)
          } else {
            RhythmFeedback(hits: placeholderHits, extraTaps: 0)
              .opacity(0)
              .accessibilityHidden(true)
          }
        }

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
            run.start(.tap, fields: fields, audio: audio) { taps in
              context.setAnswer(
                taps.isEmpty ? nil : .rhythm(tapTimesMs: taps, deviceDelayMs: deviceDelayMs))
            }

            if run.isRunning {
              context.setAnswer(nil)
            }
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
        results.map {
          RhythmFeedback.lines(hits: $0.hits, extraTaps: $0.extraTaps).joinedSentences()
        })
    }
    .onAppear {
      audio.onInterruption = { run.reset() }
    }
    .onDisappear { run.reset() }
  }

  /// A try's count with every tap missed: the room the count holds before there's a try.
  private var placeholderHits: [Rhythm.HitResult] {
    Rhythm.results(
      beatMs: fields.beatMs, deviceDelayMs: nil, expectedMs: fields.tapTimesMs, tapsMs: [],
      toleranceMs: Double(fields.toleranceMs)
    ).hits
  }
}

private struct RhythmStatus: View {
  let tempo: Int
  let rounds: Int
  let round: Int?

  var body: some View {
    HStack(spacing: 4) {
      Text(
        "\(tempo) bpm", tableName: "ActivitiesMusic",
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
    .typeStyle(.data)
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
        "Rhythm hits", tableName: "ActivitiesMusic",
        comment: "Legend: the colored cells are the taps")
    } icon: {
      RoundedRectangle(cornerRadius: 3).fill(.vizHighlight).frame(width: 10, height: 10)
    }

    Label {
      Text(
        "On time", tableName: "ActivitiesMusic", comment: "Legend: a tap that landed on its beat")
    } icon: {
      Circle().fill(.success).frame(width: 10, height: 10)
    }

    Label {
      Text(
        "Early or late", tableName: "ActivitiesMusic", comment: "Legend: a tap that missed its beat"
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
            "Check the sound delay again", tableName: "ActivitiesMusic",
            comment: "Runs the sound check again, for new headphones")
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
        Text("Listen first", tableName: "ActivitiesMusic", comment: "Plays one round of the rhythm")
      } icon: {
        Image(systemName: "headphones")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)

    let start = Button(action: onStart) {
      if hasTried {
        Label {
          Text(
            "Try again", tableName: "ActivitiesMusic",
            comment: "Runs the rhythm or the sound check again")
        } icon: {
          Image(systemName: "arrow.counterclockwise")
        }
      } else {
        Text(
          "Start tapping", tableName: "ActivitiesMusic",
          comment: "Counts in a bar, then times the taps")
      }
    }

    // A try is the answer, so once there is one, Check is the screen's filled action.
    if hasTried {
      start.buttonStyle(.outline).controlSize(.large)
    } else {
      start.buttonStyle(.mainAction).controlSize(.large)
    }
  }
}

private struct RhythmFeedback: View {
  let hits: [Rhythm.HitResult]
  let extraTaps: Int

  static func lines(hits: [Rhythm.HitResult], extraTaps: Int) -> [String] {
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
    ].compactMap(\.self)
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      ForEach(Self.lines(hits: hits, extraTaps: extraTaps), id: \.self) { line in
        Text(line)
      }
    }
    .typeStyle(.body)
    .accessibilityElement(children: .combine)
  }

  private static func detail(_ hit: Rhythm.HitResult, tap: Int) -> String? {
    let ms = Int(abs(hit.offsetMs ?? 0))

    switch hit.status {
    case .early:
      return String(
        localized: "Tap \(tap) came \(ms) ms early.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "The tap furthest off the beat came early")
    case .late:
      return String(
        localized: "Tap \(tap) came \(ms) ms late.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "The tap furthest off the beat came late")
    case .missed:
      return String(
        localized: "Tap \(tap) was missed.", table: "ActivitiesMusic",
        locale: .appLanguage, comment: "A beat of the rhythm got no tap")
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
            "Set up your sound", tableName: "ActivitiesMusic",
            comment: "Title of the rhythm sound check"
          )
          .typeStyle(.body.weight(.semibold))
          .accessibilityAddTraits(.isHeader)

          Text(status(phase))
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }

        buttons(phase)
          .opacity(calibration.isRunning ? 0 : 1)
          .disabled(calibration.isRunning)
          .accessibilityHidden(calibration.isRunning)

        RhythmTapPad(isActive: calibration.isRunning, isCountingIn: phase == .countIn) { time in
          calibration.tap(at: time)
        }
      }
      // Only the reading: speech over the clicks would throw off the taps it times.
      .announcesStatus(reading(phase))
    }
    .onAppear {
      audio.onInterruption = { calibration.cancel() }
    }
    .onDisappear { calibration.cancel() }
  }

  @ViewBuilder
  private func buttons(_ phase: RhythmCalibration.Phase) -> some View {
    ViewThatFits(in: .horizontal) {
      HStack { buttonRow(phase) }
      VStack(alignment: .leading) { buttonRow(phase) }
    }
  }

  @ViewBuilder
  private func buttonRow(_ phase: RhythmCalibration.Phase) -> some View {
    if case .done(let delay?) = phase {
      Button {
        onDone(delay)
      } label: {
        Text(
          "Continue", tableName: "ActivitiesMusic",
          comment: "Keeps the measured sound delay and opens the rhythm")
      }
      .buttonStyle(.mainAction)
      .controlSize(.large)
    } else {
      Button {
        calibration.start(audio: audio)
      } label: {
        if case .done = phase {
          Text(
            "Try again", tableName: "ActivitiesMusic",
            comment: "Runs the rhythm or the sound check again")
        } else {
          Text(
            "Start", tableName: "ActivitiesMusic",
            comment: "[start-button] Starts the clicks to tap along with")
        }
      }
      .buttonStyle(.mainAction)
      .controlSize(.large)

      Button(action: onSkip) {
        Text(
          "Skip for now", tableName: "ActivitiesMusic",
          comment: "Opens the rhythm without measuring the sound delay")
      }
      .buttonStyle(.borderless)
      .controlSize(.large)
    }
  }

  private func reading(_ phase: RhythmCalibration.Phase) -> String? {
    if case .done = phase { status(phase) } else { nil }
  }

  private func status(_ phase: RhythmCalibration.Phase) -> String {
    switch phase {
    case .countIn:
      String(
        localized: "Listen to the clicks…", table: "ActivitiesMusic",
        comment: "The sound check counts in")
    case .tapping(let click):
      String(
        localized:
          "Tap with each click\u{00A0}· \(min(click, Rhythm.calibrationClicks)) of \(Rhythm.calibrationClicks)",
        table: "ActivitiesMusic", locale: .appLanguage,
        comment: "The sound check: which click of how many")
    case .done(nil):
      String(
        localized:
          "We couldn't match enough taps to the clicks. Try again, tapping with each one.",
        table: "ActivitiesMusic", comment: "The sound check got too few taps")
    case .done:
      String(
        localized: "All set.", table: "ActivitiesMusic",
        comment: "The sound check measured the device's sound delay")
    case .idle:
      String(
        localized:
          "Speakers and headphones can play a little late. Tap along with \(Rhythm.calibrationClicks) clicks so your taps are timed right.",
        table: "ActivitiesMusic", locale: .appLanguage)
    }
  }
}
