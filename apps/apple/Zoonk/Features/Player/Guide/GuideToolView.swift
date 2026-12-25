import SwiftUI

/// The template's own canvas, drawn as this turn has it. It holds still unless the turn is about
/// pressing a part of it, moving one control or using all of it.
struct GuideToolView: View {
  private struct Drawn: Hashable {
    let tool: GuideBlock.Tool
    let presses: Int
  }

  @Environment(ActivityWork.self) private var work

  let tool: GuideBlock.Tool
  let content: ActivityStepContent
  let play: GuidePlay
  let taps: GuideTaps

  private var isFree: Bool { if case .tool = play.turn.move { true } else { false } }

  var body: some View {
    let drawn = tool.fields.map(content.drawn(from:)) ?? content

    if isFree {
      FreeTool(tool: tool, content: drawn)
        .environment(work)
    } else {
      HeldTool(tool: tool, content: drawn, play: play, taps: taps)
        // A canvas reads its place as it's made, so each new place is a new canvas.
        .id(Drawn(tool: tool, presses: play.done.presses.count))
    }
  }
}

extension ActivityStepContent {
  @MainActor
  @ViewBuilder
  fileprivate func canvas(
    _ tool: GuideBlock.Tool, use: ActivityCanvasUse, answer: ActivityAnswer?,
    wrongPart: String? = nil, setAnswer: @escaping @MainActor (ActivityAnswer?) -> Void
  ) -> some View {
    if let renderer {
      renderer.canvas(
        ActivityCanvasContext(
          use: use, wrongPart: wrongPart, template: template, payload: payload,
          check: tool.explores ? nil : check, phase: tool.explores ? .explore : .answering,
          answer: answer, setAnswer: setAnswer, complete: { _ in }, data: data, baseMap: baseMap,
          roundedAnswer: roundedAnswer, minTolerance: minTolerance, codeLanguage: codeLanguage,
          score: score))
    }
  }
}

/// The whole tool, with nothing asked. What the learner does with it stays in the practice's work.
private struct FreeTool: View {
  let tool: GuideBlock.Tool
  let content: ActivityStepContent
  @ActivityState("freeAnswer") private var answer: ActivityAnswer? = nil

  var body: some View {
    content.canvas(tool, use: .free, answer: answer ?? tool.answer) { answer = $0 }
  }
}

private struct HeldTool: View {
  @State private var work: ActivityWork
  let tool: GuideBlock.Tool
  let content: ActivityStepContent
  let play: GuidePlay
  let taps: GuideTaps

  init(tool: GuideBlock.Tool, content: ActivityStepContent, play: GuidePlay, taps: GuideTaps) {
    self.tool = tool
    self.content = content
    self.play = play
    self.taps = taps
    // What a press adds to the canvas's work, or takes from it, is the part that was pressed.
    _work = State(
      initialValue: ActivityWork(template: content.template, fields: tool.work) { fields in
        guard taps.isLive else { return }
        for (key, value) in fields where value != tool.work[key] {
          if let part = Self.changed(Self.parts(tool.work[key]), Self.parts(value)) {
            taps.press(part)
            return
          }
        }
      })
  }

  private var control: String? {
    if case .set(let rest) = play.turn.move { rest.control } else { nil }
  }

  /// Listening to a melody again answers nothing, so its player is always live.
  private var isStill: Bool {
    !(taps.isLive || (control != nil && play.isWaiting) || content.template == "notationPlayer")
  }

  var body: some View {
    content.canvas(tool, use: .turn, answer: answer, wrongPart: taps.wrong, setAnswer: moved)
      .environment(work)
      .disabled(isStill)
      .allowsHitTesting(!isStill)
      .modifier(PlacesByName(taps: content.namesNoPlaces ? taps : nil))
  }

  private var answer: ActivityAnswer? {
    if !taps.found.isEmpty { return .selection(taps.found) }
    guard let control else { return tool.answer }
    let value = (play.done.presses.last ?? play.typing)
    guard let position = Double(value) else { return tool.answer }
    if tool.answer?.kind == "numeric" { return .numeric(position) }
    return .controls((tool.answer?.positions ?? [:]).merging([control: position]) { $1 })
  }

  private func moved(_ next: ActivityAnswer?) {
    if let control, let value = next?.number ?? next?.positions?[control] {
      play.type(PressedNumber.write(value))
    }
    if taps.isLive, let ids = next?.ids, let part = Self.changed(taps.found, ids) {
      taps.press(part)
    }
  }

  private static func parts(_ value: String?) -> [String] {
    guard let value,
      case .array(let parts)? = try? JSONDecoder().decode(JSONValue.self, from: Data(value.utf8))
    else { return [] }
    return parts.compactMap { part in
      switch part {
      case .number(let number): PressedNumber.write(number)
      case .string(let id): id
      default: nil
      }
    }
  }

  private static func changed(_ before: [String], _ after: [String]) -> String? {
    after.first { !before.contains($0) } ?? before.first { !after.contains($0) }
  }
}

extension ActivityStepContent {
  /// A map's regions are shapes on one drawing, which VoiceOver can't tell apart.
  fileprivate var namesNoPlaces: Bool { template == RegionFields.template }
}

/// The places to press as buttons by their names, for whoever can't see the drawing.
private struct PlacesByName: ViewModifier {
  let taps: GuideTaps?

  func body(content: Content) -> some View {
    if let taps, taps.isLive {
      content.accessibilityRepresentation {
        VStack {
          ForEach(taps.places) { place in
            Button {
              taps.press(place.id)
            } label: {
              Text(verbatim: LessonRichText.spoken(place.text))
            }
            .accessibilityValue(taps.shown(place.id, .plain).verdict)
          }
        }
      }
    } else {
      content
    }
  }
}
