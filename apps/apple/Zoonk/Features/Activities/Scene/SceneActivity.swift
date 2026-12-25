import SwiftUI

private typealias Fields = Components.Schemas.SceneFields
private typealias Frame = Components.Schemas.SceneFrame
private typealias Drawing = Components.Schemas.SceneDrawing
private typealias Outcome = Components.Schemas.SceneOutcome

extension ActivityRenderer {
  static let scene = ActivityRenderer(
    template: "scene", panel: { _ in false },
    canvas: {
      (context: ActivityCanvasContext, fields: Fields) in
      SceneActivity(context: context, fields: fields)
    })
}

private struct Submission: Codable {
  var kind = "scene"
  var frames: [Frame]
}

func sceneComplete(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
  guard let fields = try? content.fields(as: Fields.self),
    let submission = try? answer.value.decode(as: Submission.self),
    submission.frames.count == fields.rounds.count
  else { return false }
  return submission.frames.allSatisfy { frame in
    if fields.switches.first?.kind == .action {
      return !frame.positions.contains("0")
        && frame.marked.count + frame.rejected.count == fields.things.count
    }
    return frame.none || !frame.marked.isEmpty
  }
}

private struct SceneActivity: View {
  let context: ActivityCanvasContext
  let fields: Fields
  private var frames: [Frame] {
    if let value = try? context.answer?.value.decode(as: Submission.self),
      value.frames.count == fields.rounds.count
    {
      return value.frames
    }
    return fields.rounds.enumerated().map {
      Frame(marked: [], none: false, positions: $0.element.start, rejected: [], round: $0.offset)
    }
  }
  private var outcomes: [Outcome] {
    (try? context.result?.sceneOutcomes?.decode(as: [Outcome].self)) ?? []
  }
  var body: some View {
    let answers = frames
    let results = outcomes
    VStack(spacing: 16) {
      ForEach(fields.rounds.indices, id: \.self) { index in
        SceneRound(
          fields: fields, frame: answers[index], index: index,
          outcome: results.indices.contains(index) ? results[index] : nil,
          asks: context.use == .whole
        ) { value in
          var next = answers
          next[index] = value
          context.setAnswer(try? ActivityAnswer(encoding: Submission(frames: next)))
        }
      }
    }.disabled(context.result != nil)
  }
}

private struct SceneRound: View {
  let fields: Fields
  let frame: Frame
  let index: Int
  let outcome: Outcome?
  /// A practice's turn asks what lights up itself, so its things only carry their names.
  let asks: Bool
  let submit: (Frame) -> Void
  private var views: [Components.Schemas.SceneView] { fields.rounds[index].views ?? [] }
  private var positions: [Int] { frame.positions.compactMap(\.wholeNumberValue) }
  private func move(_ control: Int, _ position: Int) {
    var updated = positions
    updated[control] = position
    var next = frame
    next.positions = updated.map(String.init).joined()
    guard let before = views.first(where: { $0.positions == frame.positions }),
      let after = views.first(where: { $0.positions == next.positions })
    else { return }
    for i in fields.things.indices
    where before.drawings[i] != after.drawings[i]
      || (!before.references.isEmpty && before.references[i] != after.references[i])
    {
      next.marked.removeAll { $0 == i }
      next.rejected.removeAll { $0 == i }
      next.none = false
    }
    submit(next)
  }
  private func choose(_ i: Int, _ yes: Bool) {
    var next = frame
    next.none = false
    next.marked.removeAll { $0 == i }
    next.rejected.removeAll { $0 == i }
    if yes && !frame.marked.contains(i) { next.marked.append(i) }
    if !yes && !frame.rejected.contains(i) { next.rejected.append(i) }
    submit(next)
  }
  private func pick(
    _ label: String, _ selected: Bool, _ verdict: Bool? = nil, action: @escaping () -> Void
  ) -> some View {
    let mark: ActivityTileMark =
      verdict.map { $0 ? .right : .wrong } ?? (selected ? .selected : .plain)
    return Button(action: action) {
      if selected && verdict == nil {
        Circle().frame(width: 8, height: 8).accessibilityHidden(true)
      }
      Text(verbatim: label)
    }.buttonStyle(ActivityTileStyle(mark: mark, isCompact: true)).accessibilityAddTraits(
      selected ? .isSelected : []
    ).accessibilityValue(mark.verdict ?? Text(verbatim: ""))
  }
  @ViewBuilder private func target(_ i: Int) -> some View {
    if asks {
      let active = frame.marked.contains(i)
      let correct = outcome?.correct.contains(i) ?? false
      pick(
        fields.things[i].name, active,
        outcome?.fair == true && active ? correct : nil
      ) { choose(i, true) }
    } else {
      Text(verbatim: fields.things[i].name).typeStyle(.body).foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center).frame(maxWidth: .infinity)
    }
  }
  var body: some View {
    if let view = views.first(where: { $0.positions == frame.positions }),
      let labels = fields.labels
    {
      let drawings = outcome?.drawings ?? view.drawings
      VStack(alignment: .leading, spacing: 8) {
        if fields.switches.first?.kind == .action {
          ForEach(fields.things.indices, id: \.self) { i in
            ScenePicture(drawing: drawings[i], width: 240, height: 164)
              .frame(maxWidth: 200).frame(maxWidth: .infinity)
            Text(verbatim: fields.things[i].name).typeStyle(.body.weight(.medium))
              .multilineTextAlignment(.center).frame(maxWidth: .infinity).accessibilityHidden(true)
            if !asks {
              EmptyView()
            } else if positions[i] == 0 {
              pick(fields.switches[i].options[1], false) { move(i, 1) }
            } else {
              HStack {
                ForEach([true, false], id: \.self) { yes in
                  let active = (yes ? frame.marked : frame.rejected).contains(i)
                  pick(
                    labels[yes ? 1 : 2], active,
                    active ? outcome.map { $0.correct.contains(i) == yes } : nil
                  ) { choose(i, yes) }
                }
              }
            }
          }
        } else {
          if let distance = fields.switches.last, distance.kind == .distance {
            HStack {
              Text(verbatim: distance.options[0]).frame(maxWidth: .infinity)
              Text(verbatim: distance.options[positions.last ?? 0]).bold().frame(
                maxWidth: .infinity)
              Color.clear.frame(maxWidth: .infinity, maxHeight: 1)
            }.font(.caption)
            ForEach(fields.things.indices, id: \.self) { i in
              HStack {
                ScenePicture(drawing: view.references[i], width: 120, height: 102)
                ScenePicture(drawing: drawings[i], width: 120, height: 102)
                target(i)
              }
            }
          } else {
            ForEach(fields.switches.indices, id: \.self) { i in
              Text(verbatim: fields.switches[i].options[positions[i]]).font(.caption)
            }
            HStack(spacing: 0) {
              ForEach(fields.things.indices, id: \.self) { i in
                ScenePicture(drawing: drawings[i], width: 140, height: 120)
              }
            }.overlay(alignment: positions.first == 0 ? .center : .trailing) {
              if fields.switches.first?.kind == .barrier {
                RoundedRectangle(cornerRadius: 4).fill(.white).frame(width: 12).padding(8)
              }
            }.clipShape(RoundedRectangle(cornerRadius: 12))
            HStack { ForEach(fields.things.indices, id: \.self) { i in target(i) } }
          }
          if asks {
            pick(
              labels[0], frame.none,
              frame.none && outcome?.fair == true ? outcome?.correct.isEmpty : nil
            ) {
              var next = frame
              next.none.toggle()
              next.marked = []
              submit(next)
            }
          }
          if fields.timing == .observe {
            ForEach(fields.switches.indices, id: \.self) { i in
              let control = fields.switches[i]
              Text(verbatim: control.label).font(.caption)
              HStack {
                ForEach(control.options.indices, id: \.self) { p in
                  let active = positions[i] == p
                  let unfair = control.kind == .fan ? p == 1 : p == 0
                  pick(
                    control.options[p], active,
                    active && unfair && outcome?.fair == false ? false : nil
                  ) { move(i, p) }
                }
              }
            }
          }
        }
      }
    }
  }
}

private struct ScenePicture: View {
  let drawing: Drawing
  let width: CGFloat
  let height: CGFloat
  var body: some View {
    Canvas { context, size in
      context.scaleBy(x: size.width / width, y: size.height / height)
      for layer in drawing.layers {
        context.drawLayer(svg: layer.path, paint: layer.color, stroke: layer.stroke)
      }
    }.aspectRatio(width / height, contentMode: .fit).accessibilityLabel(Text(verbatim: drawing.alt))
  }
}

extension GraphicsContext {
  mutating func drawLayer(svg: String, paint: String, stroke: Double) {
    let path = Path(svg: svg)
    let color = layerColor(paint)
    if stroke == 0 {
      fill(path, with: .color(color))
    } else {
      self.stroke(
        path, with: .color(color),
        style: StrokeStyle(lineWidth: stroke, lineCap: .round, lineJoin: .round))
    }
  }
  private func layerColor(_ text: String) -> Color {
    guard let rgb = Int(text.dropFirst(), radix: 16) else { return .primary }
    return Color(
      red: Double(rgb >> 16) / 255, green: Double((rgb >> 8) & 255) / 255,
      blue: Double(rgb & 255) / 255)
  }
}
