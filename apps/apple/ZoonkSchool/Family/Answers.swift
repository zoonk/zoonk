import PhotosUI
import SwiftUI
import UniformTypeIdentifiers
import ZoonkSchoolsAPI

/// One tap answers. Each says all of itself, and the one they gave stays marked.
struct AnswerButtons: View {
  let choices: [AnswerChoice]
  let chosen: String?
  let language: String
  let flow: AnswerFlow
  var size = ControlSize.large
  /// Hears what the school does now.
  var next: (AfterAnswer) -> Void = { _ in }

  var body: some View {
    VStack(spacing: 12) {
      ForEach(choices, id: \.key) { choice in
        let isChosen = choice.key == chosen

        // One thing to say, such as "I agree and sign", is what the screen is for.
        if choices.count == 1, !isChosen {
          button(choice, isChosen: false).buttonStyle(.mainAction)
        } else {
          button(choice, isChosen: isChosen).buttonStyle(.outline)
        }
      }
    }
    .buttonSizing(.flexible)
    .controlSize(size)
  }

  private func button(_ choice: AnswerChoice, isChosen: Bool) -> some View {
    BusyButton(
      isBusy: flow.doing == .choosing(choice.key), icon: isChosen ? .check : nil
    ) {
      flow.choose(choice.key, then: next)
    } label: {
      Text(verbatim: choice.label)
        .typeStyle(size == .extraLarge ? .stepHeading.weight(.medium) : .button)
        .wordedIn(language)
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
      .accessibilityLabel(Text("Stop recording", tableName: "Family"))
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

/// A paper the school asked for, as a photo or a file.
struct SendPaper: View {
  /// What a school can open, as the web's field takes it.
  private static let documents: [UTType] = [
    .pdf, .commaSeparatedText, .plainText,
    UTType(filenameExtension: "docx"), UTType(filenameExtension: "odt"),
    UTType(filenameExtension: "pptx"), UTType(filenameExtension: "xlsx"), .image,
  ].compactMap(\.self)
  /// Small print stays readable, and it fits what a request carries.
  private static let photoSide = 2400.0

  let isDone: Bool
  let flow: AnswerFlow

  @State private var isPickingPhoto = false
  @State private var isPickingFile = false
  @State private var isTakingPhoto = false
  @State private var photo: PhotosPickerItem?

  var body: some View {
    Menu {
      if UIImagePickerController.isSourceTypeAvailable(.camera) {
        way(Text("Take Photo", tableName: "Family"), "camera") { isTakingPhoto = true }
      }
      way(Text("Photo Library", tableName: "Family"), "photo.on.rectangle") {
        isPickingPhoto = true
      }
      way(Text("Choose File", tableName: "Family"), "folder") { isPickingFile = true }
    } label: {
      Label {
        if isDone {
          Text("Send another", tableName: "Family")
        } else {
          Text("Send a photo or a file", tableName: "Family")
        }
      } icon: {
        Image(systemName: "camera").coveredBySpinner(flow.doing == .sendingFile)
      }
    }
    .buttonStyle(ZoonkButtonStyle(variant: isDone ? .outline : .main))
    .buttonSizing(.flexible)
    .controlSize(.extraLarge)
    .allowsHitTesting(flow.doing == nil)
    .accessibilityBusy(flow.doing == .sendingFile)
    .photosPicker(isPresented: $isPickingPhoto, selection: $photo, matching: .images)
    .fileImporter(isPresented: $isPickingFile, allowedContentTypes: Self.documents) {
      if case .success(let url) = $0 { send(url) }
    }
    .fullScreenCover(isPresented: $isTakingPhoto) {
      CameraPicker(onTaken: send)
        .ignoresSafeArea()
    }
    .onChange(of: photo) {
      guard let photo else { return }
      self.photo = nil

      Task {
        if let picked = try? await photo.loadTransferable(type: PickedImage.self) {
          send(picked.image)
        } else {
          flow.fileUnreadable()
        }
      }
    }
  }

  private func way(_ title: Text, _ symbol: String, _ pick: @escaping () -> Void) -> some View {
    Button(action: pick) {
      Label {
        title
      } icon: {
        Image(systemName: symbol)
      }
    }
  }

  private func send(_ image: UIImage) {
    Task {
      let side = Self.photoSide

      if let data = await Task.detached(operation: { image.jpeg(longSide: side) }).value {
        flow.send(FamilyFile(name: "photo.jpg", data: data))
      } else {
        flow.fileUnreadable()
      }
    }
  }

  private func send(_ url: URL) {
    let isScoped = url.startAccessingSecurityScopedResource()
    defer { if isScoped { url.stopAccessingSecurityScopedResource() } }

    if UTType(filenameExtension: url.pathExtension)?.conforms(to: .image) == true {
      if let image = UIImage(contentsOfFile: url.path(percentEncoded: false)) {
        send(image)
      } else {
        flow.fileUnreadable()
      }
    } else if let data = try? Data(contentsOf: url) {
      flow.send(FamilyFile(name: url.lastPathComponent, data: data))
    } else {
      flow.fileUnreadable()
    }
  }
}
