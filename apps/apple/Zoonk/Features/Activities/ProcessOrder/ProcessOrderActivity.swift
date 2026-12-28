import SwiftUI

extension ActivityRenderer {
  static let processOrder = ActivityRenderer(
    template: "processOrder", continuesAfterCheck: true,
    expected: { .order($0.steps.map(\.id)) },
    canvas: { context, fields in
      ProcessOrderCanvas(fields: fields, context: context)
    }
  )
}

struct ProcessOrderFields: Decodable, Hashable, Sendable {
  struct Step: Decodable, Hashable, Sendable, Identifiable {
    /// One this version has no symbol for leaves the step with its number alone.
    struct Icon: OmittableAPIContent, Hashable, Sendable {
      let name: String

      init(from decoder: any Decoder) throws {
        name = try decoder.singleValueContainer().decode(String.self)
        guard ProcessIcons.symbol(for: name) != nil else { throw UnsupportedAPIEnum() }
      }
    }

    let icon: Icon?
    let id: String
    let text: String
    let why: String?
  }

  /// In their true order; the learner sees them shuffled.
  let steps: [Step]
}

/// The steps of something, out of order. The learner taps what comes next: a right one goes to its
/// place, and one that comes later says what it needs first.
private struct ProcessOrderCanvas: View {
  let fields: ProcessOrderFields
  let context: ActivityCanvasContext

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @ActivityState("placed") private var kept = 0
  @State private var missedId: String?
  @State private var misses = 0

  private var placed: Int { context.phase == .answering ? kept : fields.steps.count }

  /// Shuffled the same way on every visit.
  private var waiting: [ProcessOrderFields.Step] {
    let prompt =
      context.payload["prompt"].flatMap { if case .string(let text) = $0 { text } else { nil } }
      ?? ""
    let done = Set(fields.steps.prefix(placed).map(\.id))
    return ProcessOrder.shuffled(
      fields.steps, seed: "\(prompt):\(fields.steps.map(\.id).joined(separator: ","))"
    ).filter { !done.contains($0.id) }
  }

  var body: some View {
    let steps = Array(fields.steps.prefix(placed)) + waiting

    VStack(spacing: 8) {
      ForEach(Array(steps.enumerated()), id: \.element.id) { index, step in
        if index < placed {
          row(step, number: index + 1)
            .accessibilityElement(children: .combine)
        } else {
          Button {
            pick(step)
          } label: {
            row(step, number: nil)
          }
          .buttonStyle(.plain)
          .modifier(PickKey(index: index - placed))
          .accessibilityLabel(
            Text(
              "Step \(placed + 1): \(LessonRichText.spoken(step.text))", tableName: "Activities"))
        }
      }
    }
    .animation(reduceMotion ? nil : .snappy(duration: 0.35), value: placed)
    .overlay {
      if context.phase == .answering, placed == 0, missedId == nil {
        GeometryReader { box in
          ToolHand(through: [CGPoint(x: 0, y: 60), CGPoint(x: 0, y: 116)], isChoice: true)
            .offset(x: box.size.width * 2 / 3, y: 28)
        }
      }
    }
    .practiceProgress(placed, failed: misses > 0)
    .toolSaid(said)
  }

  private var said: ToolInBar.Said? {
    guard context.phase == .answering,
      let missed = fields.steps.first(where: { $0.id == missedId })
    else { return nil }
    var said = ToolInBar.Said(
      word: String(
        localized: "Something comes first", table: "Activities",
        comment:
          "Said when the learner picked a step of a process too early: other steps come before it."),
      text: missed.why ?? context.lastHint)
    said.attempt = misses
    return said
  }

  private func row(_ step: ProcessOrderFields.Step, number: Int?) -> some View {
    ProcessStepLine(
      number: number, icon: step.icon?.name,
      line: step.id == missedId ? .wrong : number != nil && context.phase != .explore ? .right : nil
    ) {
      LessonRichText(step.text)
        .typeWeight(.medium)
      if context.phase == .explore, let why = step.why {
        LessonRichText(why)
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func pick(_ step: ProcessOrderFields.Step) {
    guard step.id == fields.steps[placed].id else {
      missedId = step.id
      misses += 1
      return
    }

    missedId = nil
    // With one left, there's nothing to choose.
    let isWhole = placed + 2 >= fields.steps.count
    announcePolitely(
      String(
        localized: "\(LessonRichText.spoken(step.text)) is now step \(placed + 1).",
        table: "Activities", locale: .appLanguage,
        comment: "VoiceOver, after a step of a process moves"))
    kept = isWhole ? fields.steps.count : placed + 1

    if isWhole { context.complete(.order(fields.steps.map(\.id))) }
  }
}

/// A step of a process: its place once it has one, its icon and its words.
private struct ProcessStepLine<Words: View>: View {
  enum Line {
    case right, wrong
  }

  @ScaledMetric(relativeTo: .subheadline) private var badge = 28.0

  let number: Int?
  let icon: String?
  let line: Line?
  @ViewBuilder let words: Words

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    HStack(spacing: 12) {
      if let number {
        Text(number, format: .number)
          .typeStyle(.note.weight(.semibold).monospaced())
          .foregroundStyle(Color(.background))
          .frame(width: badge, height: badge)
          .background(Color(.foreground), in: .circle)
      }

      if let symbol = ProcessIcons.symbol(for: icon) {
        // In one square box, as Lucide draws every icon, so a wide one (a battery) isn't wider.
        Image(systemName: symbol)
          .resizable()
          .scaledToFit()
          .foregroundStyle(.mutedForeground)
          .frame(width: badge * 0.65, height: badge * 0.65)
          .accessibilityHidden(true)
      }

      VStack(alignment: .leading, spacing: 4) { words }
        .frame(maxWidth: .infinity, alignment: .leading)
        .multilineTextAlignment(.leading)
    }
    .typeStyle(.body)
    .padding(12)
    .frame(minHeight: 52)
    .background(line == .wrong ? Color.destructive.opacity(0.1) : .clear, in: shape)
    .background(.boxBackground, in: shape)
    .overlay {
      switch line {
      case .right: shape.strokeBorder(Color.success, lineWidth: 2)
      case .wrong: shape.strokeBorder(Color.destructive, lineWidth: 2)
      case nil: shape.strokeBorder(Color(.border))
      }
    }
    .contentShape(shape)
  }
}

/// Mirrors main's `process-order-model`.
enum ProcessOrder {
  /// The steps as the learner first sees them: shuffled the same way on every visit, and never
  /// already in the right order, so there is always something to do.
  static func shuffled<Step: Identifiable>(_ steps: [Step], seed: String) -> [Step] {
    let shuffled = SeededShuffle.shuffled(steps, seed: seed)
    let isInOrder = zip(shuffled, steps).allSatisfy { $0.id == $1.id }
    return isInOrder ? Array(shuffled.dropFirst() + shuffled.prefix(1)) : shuffled
  }
}
