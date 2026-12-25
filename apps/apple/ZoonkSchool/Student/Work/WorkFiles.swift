import QuickLook
import SwiftUI
import ZoonkSchoolsAPI

/// What's in so far, each opening at full size, then one tile for each way the teacher asked for. A
/// tile is a page of paper.
struct WorkFiles: View {
  @ScaledMetric(relativeTo: .body) private var threeAcross: CGFloat = 560
  @State private var columns = 2

  let accepts: [WorkToHandIn.AcceptsPayloadPayload]
  let task: HandInTask
  let flow: HandInFlow
  let recorder: VoiceRecorder
  @Binding var way: FileWay?

  private var canAdd: Bool { flow.isOpen && accepts.contains { $0 != .text } }

  var body: some View {
    if canAdd, task.isText, task.files.isEmpty, flow.unsent.isEmpty {
      // For a text a photo is the other way to write it, so it stays small until there is one.
      addPage
        .listBlock()
    } else if canAdd || !task.files.isEmpty {
      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: columns), spacing: 12
      ) {
        if let workID = task.workID {
          ForEach(Array(task.files.enumerated()), id: \.element.id) { index, file in
            HandedInTile(file: file, number: index + 1, workID: workID)
              .removable(file.label(index + 1), by: flow.isOpen ? { flow.remove(file.name) } : nil)
          }
        }

        if canAdd {
          ForEach(flow.unsent) { one in
            UnsentTile(one: one, flow: flow)
          }
          ForEach(0..<flow.uploading, id: \.self) { _ in
            WorkTile { ProgressView() }
          }
          addTiles
        }
      }
      .onGeometryChange(for: Int.self) { [threeAcross] in
        $0.size.width >= threeAcross ? 3 : 2
      } action: {
        columns = $0
      }
      .listBlock()
    }
  }

  /// For whoever wrote on paper.
  private var addPage: some View {
    AddFileMenu(add: flow.add, way: $way) {
      Label {
        Text(
          "Photo of my page", tableName: "Study",
          comment: "[button] A student wrote on paper and takes a photo of the page.")
      } icon: {
        if flow.uploading > 0 { ProgressView() } else { Image(systemName: "camera") }
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)
    .disabled(flow.uploading > 0)
  }

  @ViewBuilder private var addTiles: some View {
    if accepts.contains(.photo) {
      AddFileMenu(add: flow.add, way: $way) {
        AddTile(symbol: "camera", words: Text("Add a photo", tableName: "Study"))
      }
    }
    if accepts.contains(.voice) { RecordTile(recorder: recorder, flow: flow) }
    if accepts.contains(.file) {
      AddFileMenu(add: flow.add, way: $way, takesFiles: true) {
        AddTile(symbol: "paperclip", words: Text("Add a file", tableName: "Study"))
      }
    }
  }
}

private struct WorkTile<Content: View>: View {
  var fill = Color.muted
  @ViewBuilder let content: Content

  var body: some View {
    Color.clear
      .aspectRatio(3 / 4, contentMode: .fit)
      .overlay { content }
      .background(fill)
      .clipShape(.rect(cornerRadius: Radius.xl))
      .contentShape(.rect(cornerRadius: Radius.xl))
  }
}

private struct AddTile: View {
  let symbol: String
  let words: Text

  var body: some View {
    WorkTile(fill: .clear) {
      Image(systemName: symbol)
        .typeStyle(.section)
        .foregroundStyle(.mutedForeground)
    }
    .overlay {
      RoundedRectangle(cornerRadius: Radius.xl)
        .strokeBorder(
          Color.mutedForeground.opacity(0.6), style: StrokeStyle(lineWidth: 1, dash: [4]))
    }
    .accessibilityElement()
    .accessibilityLabel(words)
    .accessibilityAddTraits(.isButton)
  }
}

private struct RecordTile: View {
  let recorder: VoiceRecorder
  let flow: HandInFlow

  var body: some View {
    Button(action: press) {
      WorkTile(fill: .clear) {
        VStack(spacing: 8) {
          if case .recording(let startedAt) = recorder.status {
            Image(systemName: "stop.fill")
              .typeStyle(.section)
            PlanDate.stopwatch(
              from: startedAt, to: startedAt.addingTimeInterval(recorder.maxDuration)
            )
            .typeStyle(.data)
            .monospacedDigit()
          } else if recorder.status == .acquiring {
            ProgressView()
          } else {
            Image(systemName: "mic")
              .typeStyle(.section)
              .foregroundStyle(.mutedForeground)
          }

          if recorder.microphoneProblem != nil {
            Text(Self.microphoneOff)
              .typeStyle(.note)
              .multilineTextAlignment(.center)
              .padding(.horizontal, 12)
          }
        }
        .foregroundStyle(Color(.foreground))
      }
      .overlay {
        RoundedRectangle(cornerRadius: Radius.xl)
          .strokeBorder(
            recorder.isRecording ? Color(.foreground) : Color.mutedForeground.opacity(0.6),
            style: StrokeStyle(lineWidth: 1, dash: recorder.isRecording ? [] : [4]))
      }
    }
    .buttonStyle(.plain)
    .accessibilityElement()
    .accessibilityLabel(
      recorder.isRecording
        ? Text("Stop recording", tableName: "Study")
        : Text("Record your voice", tableName: "Study")
    )
    .accessibilityAddTraits(.isButton)
    .announcesStatus(
      recorder.microphoneProblem == nil ? nil : String(localized: Self.microphoneOff))
  }

  static let microphoneOff = LocalizedStringResource(
    "The microphone is off for this app", table: "Study")

  private func press() {
    guard !recorder.isRecording else {
      recorder.stop()
      return
    }

    Task {
      await recorder.start { voice in
        flow.add([
          { .init(FileToSend(name: "voice.m4a", type: "audio/mp4", data: voice.audio)) }
        ])
      }
    }
  }
}

extension HandedInFile {
  /// "Photo 1" or "File 2": what something sent is called, by its place among the rest.
  func label(_ number: Int) -> String {
    switch kind {
    case .file:
      String(
        localized: "File \(number)", table: "Study",
        comment: "For VoiceOver: something handed in, by its number.")
    case .photo:
      String(
        localized: "Photo \(number)", table: "Study",
        comment: "For VoiceOver: something handed in, by its number.")
    case .voice:
      String(
        localized: "Recording \(number)", table: "Study",
        comment: "For VoiceOver: something handed in, by its number.")
    }
  }
}

extension View {
  /// The way to take a tile out. Nil leaves it in.
  fileprivate func removable(_ name: String, by remove: (() -> Void)?) -> some View {
    overlay(alignment: .topTrailing) {
      if let remove {
        Button(action: remove) {
          Label {
            Text("Remove \(name)", tableName: "Study")
          } icon: {
            Image(systemName: "xmark")
          }
          .labelStyle(.iconOnly)
          .typeStyle(.note.weight(.medium))
          .foregroundStyle(Color(.foreground))
          .frame(width: 32, height: 32)
          .background(Color(.background), in: .circle)
          .frame(width: 44, height: 44)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
    }
  }
}

/// What the school keeps, opened in the place its kind has.
private struct HandedInTile: View {
  let file: HandedInFile
  let number: Int
  let workID: String

  var body: some View {
    let (path, label) = ("work-files/\(workID)/\(file.name)", file.label(number))

    switch file.kind {
    case .photo: PhotoTile(path: path, label: label)
    case .voice: VoiceTile(path: path, label: label)
    case .file: DocumentTile(path: path, label: label, name: file.name)
    }
  }
}

private struct PhotoTile: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var image: UIImage?
  @State private var hasFailed = false
  @State private var isWhole = false

  let path: String
  let label: String

  var body: some View {
    Button {
      if image != nil { isWhole = true }
    } label: {
      WorkTile {
        if let image {
          Image(uiImage: image)
            .resizable()
            .scaledToFill()
        } else if hasFailed {
          Image(systemName: "photo")
            .typeStyle(.section)
            .foregroundStyle(.mutedForeground)
        } else {
          ProgressView()
        }
      }
    }
    .buttonStyle(.plain)
    .accessibilityElement()
    .accessibilityLabel(Text(verbatim: label))
    .accessibilityAddTraits([.isButton, .isImage])
    .task(id: path) {
      image = await dependencies.schoolFiles.image(path)
      hasFailed = image == nil && !Task.isCancelled
    }
    .fullScreenCover(isPresented: $isWhole) {
      if let image { WholePhoto(image: image, label: label) }
    }
  }
}

/// As large as the screen, and closer with two fingers.
private struct WholePhoto: View {
  @Environment(\.dismiss) private var dismiss

  let image: UIImage
  let label: String

  var body: some View {
    NavigationStack {
      ZoomableImage(image: image, imageLabel: Text(verbatim: label))
        .sheetClose { dismiss() }
    }
    .zoonkStyles()
  }
}

private struct VoiceTile: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var voice = PlayedVoice()

  let path: String
  let label: String

  var body: some View {
    WorkTile {
      VStack(spacing: 16) {
        RecordingButton(
          loading: voice.state == .loading, playing: voice.state == .playing,
          retries: voice.state == .failed
        ) {
          let files = dependencies.schoolFiles
          voice.toggle { try await files.data(path) }
        } label: {
          Text(verbatim: label)
        }

        TimelineView(.animation(minimumInterval: 0.1, paused: voice.state != .playing)) { _ in
          Meter(value: voice.share, fill: Color(.foreground), height: 4)
            .accessibilityHidden(true)
        }
      }
      .padding(16)
    }
    .onDisappear { voice.stop() }
  }
}

private struct DocumentTile: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var opening = VisitRequest<Bool>()
  @State private var opened: URL?

  let path: String
  let label: String
  let name: String

  var body: some View {
    Button {
      let files = dependencies.schoolFiles
      opening.run {
        opened = await files.document(path, named: name)
        return opened != nil
      }
    } label: {
      WorkTile {
        if opening.isRunning {
          ProgressView()
        } else {
          VStack(spacing: 8) {
            Image(systemName: "doc.text")
              .typeStyle(.section)
              .foregroundStyle(.mutedForeground)
            if opening.outcome == false {
              Text("That file couldn’t be opened", tableName: "Study")
                .typeStyle(.note)
                .foregroundStyle(.destructiveText)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 12)
            }
          }
        }
      }
    }
    .buttonStyle(.plain)
    .accessibilityElement()
    .accessibilityLabel(Text(verbatim: label))
    .accessibilityAddTraits(.isButton)
    .quickLookPreview($opened)
    // The copy it's shown from goes as soon as it's closed.
    .onChange(of: opened) { shown, _ in
      if let shown { dependencies.schoolFiles.forget(shown) }
    }
    .onVisitEnd { opening.leave() }
  }
}

/// Still on the phone: it can go again, or be let go.
private struct UnsentTile: View {
  let one: HandInFlow.Unsent
  let flow: HandInFlow

  var body: some View {
    WorkTile {
      ZStack(alignment: .bottom) {
        if one.file.type.hasPrefix("image/"), let image = UIImage(data: one.file.data) {
          Image(uiImage: image)
            .resizable()
            .scaledToFill()
            .accessibilityLabel(Text(verbatim: one.file.name))
        } else {
          Text(verbatim: one.file.name)
            .typeStyle(.note)
            .lineLimit(2)
            .padding(.horizontal, 12)
            .frame(maxHeight: .infinity)
        }

        Button {
          flow.retry(one)
        } label: {
          Text("Try again", tableName: "Player")
        }
        .buttonStyle(.mainAction)
        .controlSize(.small)
        .padding(12)
      }
    }
    .removable(one.file.name) { flow.discard(one) }
  }
}
