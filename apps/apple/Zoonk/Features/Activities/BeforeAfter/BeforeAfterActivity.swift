import SwiftUI

extension ActivityRenderer {
  static let beforeAfter = ActivityRenderer(template: "beforeAfter", badge: .always(.beforeAfter)) {
    context, fields in
    BeforeAfterCanvas(fields: fields, context: context)
  }
}

struct BeforeAfterFields: Decodable, Hashable, Sendable {
  struct Fact: Decodable, Hashable, Sendable, Identifiable {
    let id: String
    let label: String
    let unit: String?
    let value: Double
  }

  struct State: Decodable, Hashable, Sendable {
    let description: String
    let facts: [Fact]
    let label: String
  }

  let after: State
  let before: State
  let change: String

  /// The number a numeric check grades.
  func ratio(_ factId: String) -> Double? {
    guard let before = before.facts.first(where: { $0.id == factId })?.value,
      let after = after.facts.first(where: { $0.id == factId })?.value, before != 0
    else {
      return nil
    }

    return after / before
  }
}

/// Mirrors main's `describeChange`.
enum FactChange: Hashable {
  case same
  case less(Double)
  case more(Double)
  case percent(Double)

  init(ratio: Double) {
    if abs(ratio - 1) < 1e-9 {
      self = .same
    } else if ratio > 0, ratio <= 0.5 {
      self = .less(Self.twoDigits(1 / ratio))
    } else if ratio >= 2 {
      self = .more(Self.twoDigits(ratio))
    } else {
      self = .percent(Self.twoDigits((ratio - 1) * 100))
    }
  }

  /// Two significant digits, as JavaScript's `Number(value.toPrecision(2))`.
  static func twoDigits(_ value: Double) -> Double {
    Double(String(format: "%.1e", value)) ?? value
  }
}

private struct BeforeAfterCanvas: View {
  let fields: BeforeAfterFields
  let context: ActivityCanvasContext

  @ActivityState("isRevealed") private var isRevealed = false
  @ActivityState("isSettled") private var isSettled = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @AccessibilityFocusState private var isAfterFocused: Bool

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var highlightId: String? {
    guard case .numeric(_, _, _, _, _, _, let output) = context.check else {
      return nil
    }

    return output ?? fields.before.facts.first?.id
  }

  var body: some View {
    let showsAfter = isRevealed || isChecked

    VStack(alignment: .leading, spacing: 12) {
      stateCard(fields.before, other: fields.after, isAfter: false)

      Label {
        LessonRichText(fields.change)
      } icon: {
        Image(systemName: "arrow.down")
      }
      .typeStyle(.body)

      // The after state's room is held from the start, so showing it or checking moves nothing.
      ZStack {
        stateCard(fields.after, other: fields.before, isAfter: true)
          .opacity(showsAfter ? 1 : 0)
          .accessibilityHidden(!showsAfter)
          .accessibilityFocused($isAfterFocused)

        if !showsAfter {
          Button {
            isRevealed = true
            isAfterFocused = true
          } label: {
            Text(
              "Show after: \(fields.after.label)", tableName: "Activities",
              comment: "Reveals the after state of a before-and-after comparison"
            )
            .frame(maxWidth: .infinity)
          }
          .buttonStyle(.outline)
          .controlSize(.large)
        }
      }
      .onChange(of: showsAfter, initial: true) { _, showsAfter in
        guard showsAfter, !isSettled else {
          return
        }

        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.7)) {
          isSettled = true
        }
      }
    }
  }

  @ViewBuilder
  private func stateCard(
    _ state: BeforeAfterFields.State, other: BeforeAfterFields.State, isAfter: Bool
  )
    -> some View
  {
    let card = VStack(alignment: .leading, spacing: 12) {
      Text(state.label)
        .typeStyle(.note.weight(.semibold))
        .foregroundStyle(.mutedForeground)
        .accessibilityAddTraits(.isHeader)

      ForEach(state.facts) { fact in
        factRow(fact, other: other.facts.first { $0.id == fact.id }, isAfter: isAfter)
      }

      LessonRichText(state.description)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding()
    .accessibilityElement(children: .contain)

    if isAfter {
      card.background(Color.vizAccent.opacity(0.15), in: .rect(cornerRadius: Radius.xl))
    } else {
      card.activityBox()
    }
  }

  private func factRow(
    _ fact: BeforeAfterFields.Fact, other: BeforeAfterFields.Fact?, isAfter: Bool
  )
    -> some View
  {
    let largest = max(abs(fact.value), abs(other?.value ?? 0))
    let own = largest == 0 ? 0 : abs(fact.value) / largest
    let otherShare = largest == 0 ? 0 : abs(other?.value ?? 0) / largest
    let share = isAfter && !isSettled ? otherShare : own
    let change = isAfter ? fields.ratio(fact.id).map(FactChange.init(ratio:)) : nil

    return VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .firstTextBaseline) {
        Text(fact.label)
        Spacer(minLength: 8)
        Text(ActivityNumberFormat.format(fact.value, unit: fact.unit))
          .typeWeight(.semibold)
          .monospacedDigit()
      }
      .typeStyle(.note)

      Meter(value: share, fill: isAfter ? Color.vizAccent : Color.mutedForeground)
        .accessibilityHidden(true)

      // Its line is held until the check writes the change on it.
      if let change {
        changeText(change)
          .typeStyle(.meta.weight(.semibold).monospaced())
          .foregroundStyle(fact.id == highlightId ? Color.successText : .primary)
          .opacity(isChecked ? 1 : 0)
          .accessibilityHidden(!isChecked)
      }
    }
    .accessibilityElement(children: .combine)
  }

  private func changeText(_ change: FactChange) -> Text {
    switch change {
    case .same:
      Text(
        "No change", tableName: "Activities", comment: "A fact that is the same before and after")
    case .less(let times):
      Text(
        "\(ActivityNumberFormat.format(times)) times less", tableName: "Activities",
        comment: "How many times smaller a fact is after a change")
    case .more(let times):
      Text(
        "\(ActivityNumberFormat.format(times)) times more", tableName: "Activities",
        comment: "How many times bigger a fact is after a change")
    case .percent(let percent):
      Text(verbatim: ActivityNumberFormat.format(percent, unit: "%", signed: true))
    }
  }
}
