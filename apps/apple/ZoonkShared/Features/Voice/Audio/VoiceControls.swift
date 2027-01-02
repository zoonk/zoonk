import SwiftUI
import UIKit

/// Main's `RecordButton`: a screen's main action, in its bottom bar. "Record" until the microphone
/// is on (busy while it's acquired), then "Stop" with the time, and busy again while the take is
/// checked.
struct RecordButton: View {
  let recorder: VoiceRecorder
  var isChecking = false
  let onStart: () -> Void

  var body: some View {
    Group {
      if case .recording(let startedAt) = recorder.status {
        Button {
          recorder.stop()
        } label: {
          HStack(spacing: 8) {
            Text(
              "Stop", tableName: "Voice",
              comment:
                "Stops a recording. Hints tell the learner to press it by this name.")
            // The clock moves every second, so it stays out of the button's name.
            PlanDate.stopwatch(
              from: startedAt, to: startedAt.addingTimeInterval(recorder.maxDuration)
            )
            .monospacedDigit()
            .opacity(0.7)
            .accessibilityHidden(true)
          }
        }
        .accessibilityAddTraits(.isSelected)
      } else {
        BusyButton(isBusy: recorder.status == .acquiring || isChecking, action: onStart) {
          Text(
            "Record", tableName: "Voice",
            comment:
              "Starts a recording. Hints tell the learner to press it by this name.")
        }
      }
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }
}

/// A screen whose step records puts its Record button in the screen's bottom bar: the step hands
/// its recorder here, and the bar draws `RecordButton` in its main action's place and the
/// recorder's line (`note`) right over itself, next to the Record it talks about.
@MainActor
@Observable
final class RecordInBar {
  fileprivate(set) var recorder: VoiceRecorder?
  fileprivate(set) var isChecking = false
  /// False while the microphone is off on a screen whose other way on is to skip.
  fileprivate(set) var canRecord = true
  fileprivate(set) var line: RecordNote?
  var resend: (() -> Void)?

  @ViewBuilder var resendButton: some View {
    if let resend {
      Button(action: resend) {
        Text("Try sending again", tableName: "Voice")
      }
      .buttonStyle(.outline)
    }
  }

  @ObservationIgnored fileprivate var start: (() -> Void)?

  var button: RecordButton? {
    guard canRecord, let recorder, let start else {
      return nil
    }

    return RecordButton(recorder: recorder, isChecking: isChecking, onStart: start)
  }

  var note: BarNote? {
    line?.note
  }

  /// The microphone is on or coming on, so a sound now would be in the take.
  var isRecording: Bool {
    guard let recorder else { return false }
    return recorder.status == .acquiring || recorder.isRecording
  }
}

enum RecordNote: Equatable {
  case noSpeech
  /// A round also refuses a take of the word alone, so "any words" wouldn't be true.
  case noWholeSentence
  case missedStart
  case failed
  case slow
  /// The microphone is off: how to turn it back on.
  case microphoneOff(String)
  case microphoneUnavailable
  /// Pronunciation review, where Skip is the way on.
  case microphoneUnavailableSkip

  init(_ problem: MicrophoneProblem) {
    self =
      switch problem {
      case .denied:
        .microphoneOff(
          String(
            localized: "Allow the microphone in Settings, then press Record.",
            table: "Voice",
            comment:
              "The learner refused the microphone for the app. “Record” is the label of the button that starts the recording."
          ))
      case .unavailable: .microphoneUnavailable
      }
  }

  @MainActor
  var note: BarNote {
    switch self {
    case .missedStart:
      BarNote(
        LocalizedStringResource(
          "We may have missed the start. Say it again.", table: "Voice"),
        tone: .status)
    case .noSpeech:
      BarNote(
        LocalizedStringResource(
          "We couldn’t hear any words. Try again.", table: "Voice"), tone: .waiting)
    case .noWholeSentence:
      BarNote(
        LocalizedStringResource(
          "We couldn’t hear the whole sentence. Try again.", table: "Voice"), tone: .waiting)
    case .failed:
      BarNote(
        LocalizedStringResource(
          "Not checked this time", table: "Player"))
    case .slow:
      BarNote(
        LocalizedStringResource(
          "Still checking. This is taking longer than usual.", table: "Voice"), tone: .status)
    case .microphoneUnavailable:
      BarNote(
        LocalizedStringResource(
          "We can’t use your microphone. Check it, then press Record.", table: "Voice",
          comment:
            "The microphone couldn't start (missing, or in use by something else). “Record” is the label of the button that starts the recording."
        ),
        tone: .status)
    case .microphoneUnavailableSkip:
      BarNote(
        LocalizedStringResource(
          "We can’t use your microphone", table: "Voice"),
        tone: .status)
    case .microphoneOff(let line):
      BarNote(
        line, tone: .status,
        action: BarNote.Action(
          label: Text(
            "Open Settings", tableName: "Voice",
            comment:
              "[system-settings] Opens the app’s page in iOS Settings to manage microphone access."),
          isQuiet: true
        ) {
          if let url = URL(string: UIApplication.openSettingsURLString) {
            UIApplication.shared.open(url)
          }
        })
    }
  }
}

extension View {
  /// Hands `recorder` and its `note` to the screen's bottom bar while this view shows; the bar
  /// offers Record only while `canRecord`.
  func recordsInBar(
    _ bar: RecordInBar?, recorder: VoiceRecorder, isChecking: Bool, note: RecordNote?,
    canRecord: Bool = true, start: @escaping () -> Void
  ) -> some View {
    onAppear {
      bar?.recorder = recorder
      bar?.start = start
    }
    .onChange(of: isChecking, initial: true) { _, value in bar?.isChecking = value }
    .onChange(of: canRecord, initial: true) { _, value in bar?.canRecord = value }
    .onChange(of: note, initial: true) { _, value in bar?.line = value }
    // A step removed in the update that ends its check never sends that change, so its checking
    // and its line go with its recorder.
    .onDisappear {
      if bar?.recorder === recorder {
        bar?.recorder = nil
        bar?.start = nil
        bar?.resend = nil
        bar?.isChecking = false
        bar?.canRecord = true
        bar?.line = nil
      }
    }
  }

  /// Sets `isSlow` once a check has run longer than one should (main's `CHECK_BOUNDS.slowMs`), and
  /// back as it starts again or ends.
  func slowCheck(_ isChecking: Bool, isSlow: Binding<Bool>) -> some View {
    task(id: isChecking) {
      isSlow.wrappedValue = false

      if isChecking {
        try? await Task.sleep(for: LessonGrading.slowCheck)
        isSlow.wrappedValue = !Task.isCancelled
      }
    }
  }
}
