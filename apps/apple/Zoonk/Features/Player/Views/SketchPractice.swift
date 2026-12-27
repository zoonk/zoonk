import AVFoundation
import PhotosUI
import SwiftUI

extension ActivityRenderer {
  static let sketch = ActivityRenderer(
    template: SketchFields.template, answersOnCanvas: true,
    resultTitle: { (fields: SketchFields, _) in fields.comparison },
    canvas: { context, fields in
      SketchCanvas(
        fields: fields, pictures: context.optionPictures, pending: context.imagePending,
        result: context.result != nil,
        answer: context.result?.sketch ?? context.answer,
        edit: context.setAnswer)
    })
}

struct SketchCanvas: View {
  let fields: SketchFields
  let pictures: [String: LessonStepImage]
  let pending: Bool
  var result = false
  /// The run of a drawing left for later, whose lesson is over.
  var reopened: String?
  let answer: ActivityAnswer?
  let edit: (ActivityAnswer?) -> Void

  @Environment(\.uploadSketch) private var upload

  var body: some View {
    let strokes = SketchFields.strokes(answer)
    if result {
      HStack(alignment: .top, spacing: 16) {
        VStack {
          Group {
            if case .string(let encoded) = answer?.value["thumbnail"],
              let data = Data(base64Encoded: encoded),
              let image = UIImage(data: data)
            {
              Image(uiImage: image).resizable().scaledToFit()
            } else {
              SketchInk(strokes: strokes)
            }
          }.frame(width: 96, height: 96).accessibilityHidden(true)
            .comparedBox()
          Text("Your drawing", tableName: "Player")
        }
        VStack {
          picture("construction", fields.construction, 96)
            .comparedBox()
          Text("Example from the lesson", tableName: "Player")
        }
      }.typeStyle(.note).multilineTextAlignment(.center)

    } else {
      VStack(spacing: 12) {
        picture("reference", fields.reference, 112).frame(minHeight: 112)
        Group {
          if case .string(let path) = answer?.value["pathname"] {
            SketchPhotoPreview(path: path)
              .aspectRatio(1, contentMode: .fit)
              .overlay(alignment: .bottomTrailing) {
                Button {
                  edit(nil)
                } label: {
                  Label {
                    Text("Remove photo", tableName: "Player")
                  } icon: {
                    Image(systemName: "xmark")
                  }
                  .labelStyle(.iconOnly)
                }
                .buttonStyle(.outline.icon)
                .padding(6)
              }
          } else {
            SketchPad(strokes: strokes, edit: edit) {
              if let upload {
                SketchPhotoButton(reopened: reopened, upload: upload, change: edit)
              }
            }
          }
        }
        .frame(maxWidth: 320)
      }.frame(maxWidth: .infinity)
    }
  }

  @ViewBuilder private func picture(_ key: String, _ request: SketchFields.Picture, _ size: CGFloat)
    -> some View
  {
    if pictures[key] != nil || pending {
      LessonPictureView(
        image: pictures[key], alt: request.alt, isPending: pending, drawnAspectRatio: 1
      )
      .frame(width: size, height: size)
    } else {
      Text(verbatim: request.alt).typeStyle(.note)
    }
  }
}

extension View {
  /// Two drawings side by side, each in as much room as the other.
  fileprivate func comparedBox() -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    return padding(8)
      .frame(maxWidth: .infinity, minHeight: 112)
      .background(.boxBackground, in: shape)
      .overlay { shape.strokeBorder(Color(.border)) }
  }
}

private struct SketchInk: View {
  let strokes: SketchFields.Strokes
  var body: some View {
    Canvas { context, size in
      var path = Path()
      for stroke in strokes {
        path.addLines(stroke.map { CGPoint(x: $0.x * size.width, y: $0.y * size.height) })
      }
      context.stroke(
        path, with: .foreground,
        style: StrokeStyle(lineWidth: size.width * 0.012, lineCap: .round, lineJoin: .round))
    }.clipped()
  }
}

private struct SketchPad<Corner: View>: View {
  let strokes: SketchFields.Strokes
  let edit: (ActivityAnswer?) -> Void
  /// What's in the pad's other corner.
  @ViewBuilder let corner: Corner
  @State private var line: [SketchFields.Point] = []
  @GestureState private var drawing = false
  private var room: Int { min(512, 1600 - strokes.reduce(0) { $0 + $1.count }) }
  private var full: Bool { strokes.count >= 64 || room < 2 }

  var body: some View {
    VStack(spacing: 8) {
      GeometryReader { box in
        SketchInk(strokes: strokes + [line])
          .background(.background, in: .rect(cornerRadius: Radius.xl, style: .continuous))
          .overlay {
            RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
              .strokeBorder(Color(.border))
          }
          .contentShape(Rectangle())
          .accessibilityElement()
          .accessibilityLabel(Text("Drawing pad", tableName: "Player"))
          .highPriorityGesture(
            DragGesture(minimumDistance: 0, coordinateSpace: .local)
              .updating($drawing) { _, active, _ in active = true }
              .onChanged { value in
                append(value.location, box.size)
              }
              .onEnded { value in
                append(value.location, box.size)
                if line.count > 1 { edit(SketchFields.answer(strokes + [line])) }
                line = []
              }
          )
          .onChange(of: drawing) { _, active in if !active { line = [] } }

        if strokes.isEmpty, line.isEmpty {
          // A stroke around, as a pencil goes.
          ToolHand(through: [CGPoint(x: 90, y: 20), CGPoint(x: 60, y: 90)])
            .offset(x: box.size.width / 3, y: box.size.height / 3)
        }
      }
      .aspectRatio(1, contentMode: .fit)
      .overlay(alignment: .bottomLeading) { corner.padding(6) }
      .overlay(alignment: .bottomTrailing) {
        if !strokes.isEmpty {
          Button {
            edit(SketchFields.answer(Array(strokes.dropLast())))
          } label: {
            Label {
              Text("Undo", tableName: "Player")
            } icon: {
              Image(systemName: "arrow.uturn.backward")
            }
            .labelStyle(.iconOnly)
          }
          .buttonStyle(.ghost.icon)
          .disabled(drawing)
          .padding(6)
        }
      }

      if full {
        Text("Drawing pad full. Undo a stroke to keep drawing.", tableName: "Player").typeStyle(
          .note)
      }
    }
  }
  private func append(_ location: CGPoint, _ size: CGSize) {
    guard !full, line.count < room else { return }
    let point = SketchFields.Point(x: location.x / size.width, y: location.y / size.height)
    if point != line.last { line.append(point) }
  }
}

struct ReopenSketch: View {
  let store: LessonPlayerStore
  let step: LessonStep
  let content: ActivityStepContent
  let fields: SketchFields
  let runId: String
  let review: () -> Void
  @State private var answer: ActivityAnswer?
  @State private var attemptId = UUID().uuidString
  @State private var hint = 0
  @State private var retry = false
  @State private var opened = false
  @State private var slow = false
  @State private var busy = false
  @State private var result = false
  @State private var failed = false

  var body: some View {
    LessonPage(store: store) {
      VStack(alignment: .leading, spacing: 16) {
        if !opened {
          Label {
            Text("Lesson complete", tableName: "Player")
          } icon: {
            Image(systemName: "checkmark")
          }.typeStyle(.lessonText)
          Label {
            Text(verbatim: step.practice?.bridge.title ?? content.prompt).bold()
          } icon: {
            Image(systemName: "pencil")
          }.frame(maxWidth: .infinity, alignment: .leading).padding().background(
            .muted, in: .rect(cornerRadius: Radius.lg))
          if let summary = store.lesson?.summary {
            LessonSummaryIdeas(ideas: summary.ideas.map(\.text))
          }
        } else {
          LessonQuestionText(text: result ? fields.comparison : content.prompt)
          SketchCanvas(
            fields: fields, pictures: step.optionPictures, pending: step.imagePending,
            result: result, reopened: runId, answer: answer, edit: edit
          )
          .environment(
            \.uploadSketch,
            SketchUpload { image, reopened in
              await store.uploadSketch(image, stepId: step.id, reopened: reopened)
            }
          )
          .disabled(busy).allowsHitTesting(!busy).activityPanel()
          if result {
            Text(verbatim: content.check.explanation ?? "")
          } else if let hints = step.practice?.hints {
            if hint > 0 { Text(verbatim: hints[hint - 1].text) }
            if hint < hints.count {
              Button {
                hint += 1
              } label: {
                Text("Hint", tableName: "Player")
              }
            }
          }
        }
      }
    }.slowCheck(busy, isSlow: $slow).bottomBar(
      note: BarNote.lessonCheck(failed: failed, slow: busy && slow),
      band: result ? PracticeAssessment(sketch: answer)?.band(content: content, next: review) : nil
    ) {
      StepBackButton(label: Text("Previous screen", tableName: "Player"), action: review).disabled(
        busy)
      if result {
        Button {
          edit(nil)
          retry = true
          result = false
        } label: {
          Text("Try again", tableName: "Player")
        }.buttonStyle(.outline)
      } else {
        if !opened {
          Button(action: review) {
            Text("Review lesson", tableName: "Player")
          }.buttonStyle(.outline)
        }
      }
      BusyButton(isBusy: busy, action: press) {
        if !opened {
          Text("Open practice", tableName: "Player")
        } else if result {
          Text("Continue", tableName: "Player")
        } else {
          Text("See result", tableName: "Player")
        }
      }.keyboardShortcut(.defaultAction).buttonStyle(.mainAction).barMainAction().disabled(
        opened && !result && fields.distance(answer) > 0)
      LessonAskButton(store: store, canOffer: false)
    }.lonePage().onAppear { store.isSpread = false }
      .lessonAnswerOption(opened && !result && !busy ? .notNow : nil, choose: { review() })
  }
  private func edit(_ next: ActivityAnswer?) {
    guard !busy, !result || next == nil else { return }
    answer = next
    attemptId = UUID().uuidString
    failed = false
  }
  private func press() {
    if !opened {
      opened = true
      return
    }
    if result {
      review()
      return
    }
    guard let answer, !busy else { return }
    failed = false
    busy = true
    Task {
      let response = await store.submitPractice(
        nil, stepId: step.id, reopened: runId, usedHelp: hint > 0, sketch: answer,
        attemptId: attemptId, retrySketch: retry)
      if let drawing = response?.sketch {
        self.answer = drawing
        result = true
      }
      failed = !result
      busy = false
    }
  }
}

private struct SketchPhotoPreview: View {
  let path: String
  @Environment(\.imageLoader) private var images
  @Environment(SessionStore.self) private var session
  var body: some View {
    if let images {
      LessonPrivatePicture(
        loader: images, token: session.authenticatedSession?.bearerToken,
        url: AppConfiguration.current.apiBaseURL.appending(path: "v1/files").appending(path: path),
        placeholder: LessonPicturePlaceholder(alt: nil, isDrawing: false))
    }
  }
}

/// Sends a photo of a drawing made on paper.
struct SketchUpload {
  let send: @MainActor (UIImage, _ reopened: String?) async -> ActivityAnswer?
}

extension EnvironmentValues {
  /// Nil where a drawing can't be sent.
  @Entry var uploadSketch: SketchUpload?
}

/// For a drawing made on paper.
private struct SketchPhotoButton: View {
  var reopened: String?
  let upload: SketchUpload
  let change: (ActivityAnswer?) -> Void
  @State private var selected: PhotosPickerItem?
  @State private var choosing = false
  @State private var camera = false
  @State private var failed = false
  @State private var busy = false
  var body: some View {
    Menu {
      if UIImagePickerController.isSourceTypeAvailable(.camera) {
        Button {
          Task {
            if await AVCaptureDevice.requestAccess(for: .video) {
              camera = true
            } else {
              failed = true
            }
          }
        } label: {
          Label {
            Text("Take Photo", tableName: "Onboarding")
          } icon: {
            Image(systemName: "camera")
          }
        }
      }
      Button {
        choosing = true
      } label: {
        Label {
          Text("Photo Library", tableName: "Onboarding")
        } icon: {
          Image(systemName: "photo.on.rectangle")
        }
      }
    } label: {
      if busy {
        ProgressView()
          .accessibilityLabel(Text("Adding photo…", tableName: "Player"))
      } else {
        Label {
          Text("Add photo", tableName: "Player")
        } icon: {
          Image(systemName: "camera")
        }
        .labelStyle(.iconOnly)
      }
    }
    .disabled(busy)
    .buttonStyle(.ghost.icon)
    .photosPicker(isPresented: $choosing, selection: $selected, matching: .images)
    .onChange(of: selected) { _, item in
      guard let item else { return }
      selected = nil
      add { try? await item.loadTransferable(type: PickedImage.self)?.image }
    }
    .fullScreenCover(isPresented: $camera) {
      CameraPicker { image in add { image } }.ignoresSafeArea()
    }
    .alert(
      Text("Couldn’t add the photo. Try again or draw on the pad.", tableName: "Player"),
      isPresented: $failed
    ) {}
  }
  private func add(_ load: @escaping () async -> UIImage?) {
    busy = true
    Task {
      defer { busy = false }
      guard let image = await load(), let answer = await upload.send(image, reopened)
      else {
        failed = true
        return
      }
      change(answer)
    }
  }
}
