import QuickLook
import SwiftUI
import ZoonkSchoolsAPI

/// What's in so far, each opening at full size.
struct WorkTiles: View {
  @ScaledMetric(relativeTo: .body) private var threeAcross: CGFloat = 560
  @State private var columns = 2

  let task: HandInTask
  let flow: HandInFlow
  let isOpen: Bool

  var body: some View {
    if !task.files.isEmpty || (isOpen && (flow.uploading > 0 || !flow.unsent.isEmpty)) {
      LazyVGrid(
        columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: columns), spacing: 12
      ) {
        if let workID = task.workID {
          ForEach(Array(task.files.enumerated()), id: \.element.id) { index, file in
            HandedInTile(file: file, number: index + 1, workID: workID)
              .removable(
                file.kind.label(index + 1), by: isOpen ? { flow.remove(file.name) } : nil)
          }
        }

        if isOpen {
          ForEach(flow.unsent) { one in
            UnsentTile(one: one, flow: flow)
          }
          ForEach(0..<flow.uploading, id: \.self) { _ in
            WorkTile { ProgressView() }
          }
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
}

/// One picture for each way the teacher asked for, in one row: each is a short word under its
/// picture, and as wide as a third of it even when it's alone.
struct WaysToHandIn: View {
  private static let row = 3

  @Environment(\.stacksContent) private var isStacked

  let accepts: [WorkToHandIn.AcceptsPayloadPayload]
  let flow: HandInFlow
  let recorder: VoiceRecorder
  @Binding var way: FileWay?
  /// Nil once there's a box to write in.
  let write: (() -> Void)?

  private var count: Int {
    accepts.count { $0 != .text } + (write == nil ? 0 : 1)
  }

  var body: some View {
    if count > 0 {
      let row =
        isStacked ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
      row {
        if accepts.contains(.photo) {
          AddFileMenu(add: flow.add, way: $way) {
            Door(
              String(
                localized: "Photo", table: "Study",
                comment: "[noun] A student takes a photo of what they did to hand it in."),
              kind: .file, open: nil)
          }
          .buttonStyle(.press)
        }
        if accepts.contains(.voice) { VoiceDoor(recorder: recorder, flow: flow) }
        if let write {
          Door(
            String(
              localized: "Write", table: "Study",
              comment: "A student writes their answer here to hand it in."),
            kind: .writing, open: write)
        }
        if accepts.contains(.file) {
          AddFileMenu(add: flow.add, way: $way, takesFiles: true) {
            Door(
              String(
                localized: "File", table: "Study",
                comment: "[noun] A student picks a file from their device to hand it in."),
              kind: .worksheet, open: nil)
          }
          .buttonStyle(.press)
        }
        if !isStacked {
          ForEach(0..<max(0, Self.row - count), id: \.self) { _ in
            Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
          }
        }
      }
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: 560, alignment: .leading)
      .listBlock()
    }
  }
}

private struct VoiceDoor: View {
  let recorder: VoiceRecorder
  let flow: HandInFlow

  var body: some View {
    Group {
      if case .recording(let startedAt) = recorder.status {
        Door(
          String(
            localized: "Stop recording", table: "Study",
            comment: "[voice] Ends a recording of somebody's voice."),
          art: .drawing { side in
            AnyView(Image(systemName: "stop.fill").resizable().scaledToFit().padding(side * 0.28))
          }, open: recorder.stop
        )
        .overlay(alignment: .bottom) {
          PlanDate.stopwatch(
            from: startedAt, to: startedAt.addingTimeInterval(recorder.maxDuration)
          )
          .typeStyle(.data)
          .monospacedDigit()
          .foregroundStyle(.mutedForeground)
          .padding(.bottom, 2)
          .accessibilityHidden(true)
        }
      } else {
        Door(
          String(
            localized: "Voice", table: "Study",
            comment: "[noun] A student records their voice to hand it in."),
          kind: .readAloud,
          line: recorder.microphoneProblem == nil ? nil : String(localized: Self.microphoneOff),
          isBusy: recorder.status == .acquiring, open: record)
      }
    }
    .announcesStatus(
      recorder.microphoneProblem == nil ? nil : String(localized: Self.microphoneOff))
  }

  private static let microphoneOff = LocalizedStringResource(
    "The microphone is off for this app", table: "Study")

  private func record() {
    Task {
      await recorder.start { voice in
        flow.add([
          { .init(FileToSend(name: "voice.m4a", type: "audio/mp4", data: voice.audio)) }
        ])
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
    let (path, label) = ("work-files/\(workID)/\(file.name)", file.kind.label(number))

    switch file.kind {
    case .photo: PhotoTile(path: path, label: label)
    case .voice: VoiceTile(path: path, label: label)
    case .file: DocumentTile(path: path, label: label, name: file.name)
    }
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
