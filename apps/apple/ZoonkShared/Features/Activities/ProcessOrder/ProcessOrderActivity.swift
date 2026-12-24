import SwiftUI

extension ActivityRenderer {
  static let processOrder = ActivityRenderer(
    template: "processOrder",
    expected: { .order($0.steps.map(\.id)) },
    explain: { (checked: ActivityChecked, fields: ProcessOrderFields) in
      guard !checked.isCorrect || fields.steps.contains(where: { $0.why != nil }) else {
        return nil
      }

      return AnyView(ProcessOrderExplain(fields: fields, answer: checked.answer))
    },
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

private struct ProcessOrderCanvas: View {
  let fields: ProcessOrderFields
  let context: ActivityCanvasContext

  @ActivityState private var order: [String]
  @ActivityState("selectedId") private var selectedId: String? = nil

  init(fields: ProcessOrderFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context

    let prompt =
      context.payload["prompt"].flatMap { if case .string(let text) = $0 { text } else { nil } }
      ?? ""
    _order = ActivityState(
      wrappedValue: context.answer?.ids
        ?? ProcessOrder.shuffled(
          fields.steps, seed: "\(prompt):\(fields.steps.map(\.id).joined(separator: ","))"
        )
        .map(\.id), "order")
  }

  var body: some View {
    switch context.phase {
    case .answering, .checked:
      steps
    case .explore:
      explore
    }
  }

  /// The learner's order; after the check, the right one, each step saying where the learner had it.
  private var steps: some View {
    let byId = Dictionary(fields.steps.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    let isChecked = if case .checked = context.phase { true } else { false }
    let results = Dictionary(
      ProcessOrder.results(expected: fields.steps.map(\.id), order: context.answer?.ids ?? []).map {
        ($0.id, OrderStepCheck(position: $0.position, had: $0.learnerPosition))
      }, uniquingKeysWith: { first, _ in first })

    return OrderSteps(
      order: isChecked ? fields.steps.map(\.id) : order, selectedId: $selectedId,
      text: { byId[$0]?.text }, icon: { byId[$0]?.icon?.name },
      checked: isChecked ? { results[$0] } : nil,
      onReorder: { moved in
        order = moved
        context.setAnswer(.order(moved))
      })
  }

  private var explore: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(Array(fields.steps.enumerated()), id: \.element.id) { index, step in
        ProcessStepRow(position: index + 1, icon: step.icon?.name, mark: .plain) {
          VStack(alignment: .leading, spacing: 4) {
            LessonRichText(step.text)
              .typeWeight(.medium)
            if let why = step.why {
              LessonRichText(why)
                .foregroundStyle(.mutedForeground)
            }
          }
        }
        .typeStyle(.body)
        .padding(12)
        .background(Color.boxBackground, in: .rect(cornerRadius: Radius.xl))
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// Main's `ProcessOrderExplain`: each step in the right order with why it comes there, and where
/// the learner had put it.
private struct ProcessOrderExplain: View {
  let fields: ProcessOrderFields
  let answer: ActivityAnswer?

  var body: some View {
    let results = ProcessOrder.results(
      expected: fields.steps.map(\.id), order: answer?.ids ?? [])

    ActivityExplainLines(
      label: Text(
        "The right order", tableName: "Activities")
    ) {
      ForEach(Array(fields.steps.enumerated()), id: \.element.id) { index, step in
        let had = results[index].learnerPosition

        ActivityExplainLine {
          ActivityExplainNumber(number: index + 1)
        } title: {
          VStack(alignment: .leading, spacing: 2) {
            LessonRichText(step.text)

            if let had, had != index + 1 {
              Text(
                "You had it at \(had)", tableName: "Activities"
              )
              .typeStyle(.meta)
              .foregroundStyle(.destructiveText)
            }
          }
        } note: {
          if let why = step.why {
            LessonRichText(why)
          }
        }
      }
    }
  }
}

/// Mirrors main's `process-order-model`.
enum ProcessOrder {
  struct StepResult: Hashable {
    let id: String
    /// Where the learner put the step, 1-based, or nil when it isn't in their order.
    let learnerPosition: Int?
    let position: Int
  }

  /// The steps as the learner first sees them: shuffled the same way on every visit, and never
  /// already in the right order, so there is always something to do.
  static func shuffled<Step: Identifiable>(_ steps: [Step], seed: String) -> [Step] {
    let shuffled = SeededShuffle.shuffled(steps, seed: seed)
    let isInOrder = zip(shuffled, steps).allSatisfy { $0.id == $1.id }
    return isInOrder ? Array(shuffled.dropFirst() + shuffled.prefix(1)) : shuffled
  }

  static func results(expected: [String], order: [String]) -> [StepResult] {
    expected.enumerated().map { index, id in
      StepResult(
        id: id, learnerPosition: order.firstIndex(of: id).map { $0 + 1 }, position: index + 1)
    }
  }
}
