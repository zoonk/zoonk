import SwiftUI

extension ActivityRenderer {
  static let sketch = ActivityRenderer(
    template: SketchFields.template, answersOnCanvas: true,
    resultTitle: { (fields: SketchFields, _) in fields.comparison },
    canvas: { context, fields in
      SketchCanvas(
        fields: fields, pictures: context.optionPictures, pending: context.imagePending,
        preview: context.preview, result: context.result != nil,
        answer: context.result?.sketch ?? context.answer,
        edit: context.setAnswer)
    })
}

struct SketchCanvas: View {
  let fields: SketchFields
  let pictures: [String: LessonStepImage]
  let pending: Bool
  var preview = false
  var result = false
  let answer: ActivityAnswer?
  let edit: (ActivityAnswer?) -> Void

  var body: some View {
    let strokes = SketchFields.strokes(answer)
    if result {
      HStack(alignment: .top, spacing: 16) {
        VStack {
          SketchInk(strokes: strokes).frame(width: 96, height: 96).accessibilityHidden(true)
            .padding(8).frame(maxWidth: .infinity).background(
              .background, in: .rect(cornerRadius: Radius.md))
          Text("Your drawing", tableName: "Player")
        }
        VStack {
          picture("construction", fields.construction, 96)
            .padding(8).frame(maxWidth: .infinity).background(
              .background, in: .rect(cornerRadius: Radius.md))
          Text("Example from the lesson", tableName: "Player")
        }
      }.typeStyle(.note).multilineTextAlignment(.center)
    } else {
      VStack(spacing: 12) {
        picture("reference", fields.reference, preview ? 160 : 128)
        if !preview { SketchPad(strokes: strokes, edit: edit) }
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

private struct SketchPad: View {
  let strokes: SketchFields.Strokes
  let edit: (ActivityAnswer?) -> Void
  @State private var line: [SketchFields.Point] = []
  @GestureState private var drawing = false
  private var room: Int { min(512, 1600 - strokes.reduce(0) { $0 + $1.count }) }
  private var full: Bool { strokes.count >= 64 || room < 2 }

  var body: some View {
    VStack(spacing: 0) {
      GeometryReader { box in
        SketchInk(strokes: strokes + [line])
          .background(.background, in: .rect(cornerRadius: Radius.md))
          .overlay(RoundedRectangle(cornerRadius: Radius.md).stroke(.secondary.opacity(0.3)))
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
      }.aspectRatio(1, contentMode: .fit).frame(maxWidth: 256)
      Button {
        edit(SketchFields.answer(Array(strokes.dropLast())))
      } label: {
        Label {
          Text("Undo", tableName: "Player")
        } icon: {
          Image(systemName: "arrow.uturn.backward")
        }
      }.disabled(strokes.isEmpty || drawing)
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
  @State private var opened = false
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
            result: result, answer: answer, edit: { answer = $0 }
          )
          .disabled(busy).allowsHitTesting(!busy).padding().background(
            .muted, in: .rect(cornerRadius: Radius.lg))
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
          if failed { Text("Something went wrong. Try again.", tableName: "Player") }
        }
      }
    }.bottomBar {
      StepBackButton(label: Text("Previous screen", tableName: "Player"), action: review).disabled(
        busy)
      if !result {
        Button(action: review) {
          if opened {
            Text("Not now", tableName: "Player")
          } else {
            Text("Review lesson", tableName: "Player")
          }
        }.buttonStyle(.outline).disabled(busy)
      }
      BusyButton(isBusy: busy, action: press) {
        if !opened {
          Text("Open practice", tableName: "Player")
        } else if result {
          Text("Continue", tableName: "Player")
        } else {
          Text("See result", tableName: "Player")
        }
      }.buttonStyle(.mainAction).barMainAction().disabled(
        opened && !result && fields.distance(answer) > 0)
    }.lonePage()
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
    busy = true
    Task {
      let response = await store.submitPractice(
        nil, stepId: step.id, reopened: runId, usedHelp: hint > 0, sketch: answer,
        attemptId: attemptId)
      if let drawing = response?.sketch {
        self.answer = drawing
        result = true
      }
      failed = !result
      busy = false
    }
  }
}
