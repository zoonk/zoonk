import SwiftUI
import ZoonkSchoolsAPI

/// One tap answers. They weigh the same, each says all of itself, and the one they gave stays marked.
struct AnswerButtons: View {
  /// Two this short share a row, in any language.
  private static let short = 14

  @Environment(\.stacksContent) private var isStacked

  let choices: [AnswerChoice]
  let chosen: String?
  let language: String
  let flow: AnswerFlow
  /// Hears what they said and what the school does now.
  var then: (_ choice: String, _ next: AfterAnswer) -> Void = { _, _ in }

  var body: some View {
    let isPair = choices.count == 2 && choices.allSatisfy { $0.label.count <= Self.short }
    let layout =
      isPair && !isStacked
      ? AnyLayout(HStackLayout(spacing: 12)) : AnyLayout(VStackLayout(spacing: 12))

    layout { ForEach(choices, id: \.key) { button($0) } }
      .buttonSizing(.flexible)
      .controlSize(.extraLarge)
  }

  private func button(_ choice: AnswerChoice) -> some View {
    let isChosen = choice.key == chosen

    return BusyButton(
      isBusy: flow.doing == .choosing(choice.key), icon: isChosen ? .check : nil
    ) {
      flow.choose(choice.key) { then(choice.key, $0) }
    } label: {
      Text(verbatim: choice.label)
        .typeStyle(.stepHeading.weight(.semibold))
        .wordedIn(language)
    }
    .buttonStyle(.outline)
    .onCover()
    .overlay {
      if isChosen {
        RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
          .strokeBorder(Color(.foreground), lineWidth: 2)
      }
    }
    .accessibilityAddTraits(isChosen ? .isSelected : [])
  }
}

/// More than a tap says, written or spoken. A spoken one comes back as words and as the answer it
/// sounded like, to look at first.
struct SayMore: View {
  let message: SeenMessage
  @Bindable var flow: AnswerFlow

  @State private var recorder = VoiceRecorder(maxDuration: AnswerFlow.longestVoice)
  @State private var isFocused = false

  private var meant: AnswerChoice? {
    message.choices.first { $0.key == flow.heard?.choice }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let meant {
        Text(verbatim: meant.label)
          .typeStyle(.rowTitle)
          .wordedIn(message.writtenIn)
          .padding(.horizontal, 14)
          .padding(.vertical, 8)
          .panel(cornerRadius: 20)
      }

      HStack(alignment: .bottom, spacing: 8) {
        MultilineTextField(
          text: $flow.words, limit: AnswerFlow.mostWords, lines: 1...8,
          prompt: Text(verbatim: message.ours.write), label: Text(verbatim: message.ours.write),
          isFocused: $isFocused, isReadOnly: isLocked
        )
        .typeStyle(.reading)
        .wordedIn(message.language)
        .fieldBorder(isFocused: isFocused)

        if flow.canSay {
          BusyButton(isBusy: flow.doing == .writing, icon: .send, action: flow.say) {
            Text("Send", tableName: "Family")
          }
          .labelStyle(.iconOnly)
          .buttonStyle(.mainAction.icon)
        } else if !recorder.isUnavailable {
          voiceButton
        }
      }
      .controlSize(.large)

      if let problem = recorder.status.startProblem {
        let note =
          problem == .denied
          ? RecordNote.microphoneOff(
            String(localized: "Your microphone is off", table: "Voice"))
          : RecordNote.microphoneUnavailableSkip
        note.note
      }
    }
    .onDisappear { recorder.cancel() }
  }

  private var isLocked: Bool { flow.doing != nil || recorder.isRecording }

  @ViewBuilder private var voiceButton: some View {
    if case .recording(let startedAt) = recorder.status {
      Button(action: recorder.stop) {
        HStack(spacing: 8) {
          Image(systemName: "stop.fill")
          PlanDate.stopwatch(
            from: startedAt, to: startedAt.addingTimeInterval(AnswerFlow.longestVoice)
          )
          .monospacedDigit()
        }
      }
      .buttonStyle(.mainAction)
      .accessibilityLabel(
        Text(
          "Stop recording", tableName: "Family",
          comment: "[voice] Ends a recording of somebody's voice."))
    } else {
      BusyButton(isBusy: recorder.status == .acquiring || flow.doing == .hearing) {
        Task { await recorder.start { flow.hear(.voice($0.audio)) } }
      } label: {
        Image(systemName: "mic")
      }
      .buttonStyle(.outline.icon)
      .accessibilityLabel(Text("Answer by voice", tableName: "Family"))
    }
  }
}

/// Every page of the paper the school asked for, or of a doctor's note for a child who's sick.
struct SendPapers: View {
  let message: SeenMessage
  /// In the family's own words.
  let label: String
  let flow: AnswerFlow
  @Binding var way: FileWay?

  /// The paper is what the message is for, and not one more page or something beside the answer.
  private var isMain: Bool { message.kind == .file && message.answer?.papers.isEmpty != false }

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      AddFileMenu(add: flow.send, way: $way, takesFiles: true) {
        Label {
          Text(verbatim: label)
            .typeStyle(.stepHeading.weight(.medium))
            .wordedIn(message.language)
        } icon: {
          Image(systemName: "camera").coveredBySpinner(flow.doing == .sendingFile)
        }
      }
      .buttonStyle(ZoonkButtonStyle(variant: isMain ? .main : .outline))
      .background {
        if !isMain { Color.clear.onCover() }
      }
      .buttonSizing(.flexible)
      .controlSize(.extraLarge)
      .allowsHitTesting(flow.doing == nil)
      .accessibilityBusy(flow.doing == .sendingFile)

      if let problem = flow.problem, problem.isOfFile { FailureLine(message: problem.words) }

      if flow.hasUnsent {
        BusyButton(isBusy: flow.doing == .sendingFile, icon: .retry, action: flow.sendAgain) {
          Text("Try again", tableName: "Player")
        }
        .buttonStyle(.outline)
        .controlSize(.large)
      }
    }
  }
}
