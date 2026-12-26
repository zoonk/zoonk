import SwiftUI

extension ActivityRenderer {
  static let beforeAfter = ActivityRenderer(
    template: "beforeAfter", badge: .always(.beforeAfter),
    question: { (_: BeforeAfterFields, check, work) in
      // The number compares both states, so it's asked once both show.
      guard case .numeric = check else { return .ready }
      return work.value("isRevealed") == true ? .ready : .filling
    },
    canvas: { context, fields in
      BeforeAfterCanvas(fields: fields, context: context)
    })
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

private struct BeforeAfterCanvas: View {
  let fields: BeforeAfterFields
  let context: ActivityCanvasContext

  @ActivityState("isRevealed") private var isRevealed = false
  @ActivityState("isSettled") private var isSettled = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @AccessibilityFocusState private var isAfterFocused: Bool

  private var highlightId: String? {
    guard case .numeric(_, _, _, _, _, _, let output) = context.check else {
      return nil
    }

    return output ?? fields.before.facts.first?.id
  }

  var body: some View {
    let showsAfter = isRevealed || context.phase.isChecked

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
              "Show after: \(fields.after.label)", tableName: "Activities"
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
      card.background(Color.vizAccentSoft, in: .rect(cornerRadius: Radius.xl))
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
          .foregroundStyle(fact.id == highlightId ? Color.successText : Color(.foreground))
          .opacity(context.phase.isChecked ? 1 : 0)
          .accessibilityHidden(!context.phase.isChecked)
      }
    }
    .accessibilityElement(children: .combine)
  }

  private func changeText(_ change: FactChange) -> Text {
    switch change {
    case .same:
      Text(
        "No change", tableName: "Activities")
    case .less(let times):
      Text(
        "\(ActivityNumberFormat.format(times)) times less", tableName: "Activities")
    case .more(let times):
      Text(
        "\(ActivityNumberFormat.format(times)) times more", tableName: "Activities")
    case .percent(let percent):
      Text(verbatim: ActivityNumberFormat.format(percent, unit: "%", signed: true))
    }
  }
}
