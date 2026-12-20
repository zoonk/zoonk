import SwiftUI

extension ActivityRenderer {
  static let labeledDiagram = ActivityRenderer(
    template: "labeledDiagram",
    mistakeReason: { content, answer in
      guard let fields = try? content.fields(as: LabeledDiagramFields.self) else { return nil }
      return fields.mixUps(answer.pairs ?? [:]).first?.feedback ?? content.check.explanation
    },
    expected: { $0.expected },
    explain: { (checked: ActivityChecked, fields: LabeledDiagramFields) in
      let mixUps = fields.mixUps(checked.answer?.pairs ?? [:])
      return mixUps.isEmpty ? nil : AnyView(LabeledDiagramExplain(mixUps: mixUps))
    },
    canvas: { context, fields in
      LabeledDiagramCanvas(fields: fields, context: context)
    }
  )
}

struct LabeledDiagramFields: Decodable, Hashable, Sendable {
  struct Part: Decodable, Hashable, Sendable {
    let label: String
    /// What the part's number marks, in English, for the drawing.
    let part: String
  }

  struct MixUp: Decodable, Hashable, Sendable {
    let feedback: String
    let labels: [String]
  }

  let distractors: [String]
  let mixUps: [MixUp]
  /// In the picture's numbered order: the first part is spot 1.
  let parts: [Part]

  /// Spot keys ("1", "2", ...) with the name each takes, as core's answer key.
  var slots: [(key: String, label: String)] {
    parts.enumerated().map { (String($0.offset + 1), $0.element.label) }
  }

  var expected: ActivityExpectedAnswer {
    .assignment(
      Dictionary(slots.map { ($0.key, $0.label) }, uniquingKeysWith: { first, _ in first }))
  }

  struct SpotMixUp: Hashable {
    let key: String
    let label: String
    let placed: String
    let feedback: String
  }

  /// Main's `diagramMixUps`: each spot the learner named with a name the writer says is mixed up
  /// with the right one, and why.
  func mixUps(_ placements: [String: String]) -> [SpotMixUp] {
    slots.compactMap { slot in
      let placed = placements[slot.key]
      return mixUpFeedback(correct: slot.label, placed: placed).map {
        SpotMixUp(key: slot.key, label: slot.label, placed: placed ?? "", feedback: $0)
      }
    }
  }

  func mixUpFeedback(correct: String, placed: String?) -> String? {
    guard let placed, placed != correct else {
      return nil
    }

    return mixUps.first { $0.labels.contains(placed) && $0.labels.contains(correct) }?.feedback
  }
}

private struct LabeledDiagramCanvas: View {
  let fields: LabeledDiagramFields
  let context: ActivityCanvasContext

  @ActivityState private var placements: [String: String]
  @ActivityState private var activeKey: String?
  @State private var targetedKey: String?

  init(fields: LabeledDiagramFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context

    let placements = context.answer?.pairs ?? [:]
    _placements = ActivityState(wrappedValue: placements, "placements")
    _activeKey = ActivityState(
      wrappedValue: Self.nextEmpty(after: nil, placements: placements, fields: fields), "activeKey")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  private var names: [String] {
    SeededShuffle.shuffled(
      fields.parts.map(\.label) + fields.distractors,
      seed: fields.parts.map(\.part).joined(separator: ","))
  }

  var body: some View {
    if case .explore = context.phase {
      key
    } else {
      board
    }
  }

  private var board: some View {
    let unplaced = names.filter { !placements.values.contains($0) }
    let activeNumber = isChecked ? nil : activeKey

    // The highlighted spot, the chips' handles and each filled spot's ✕ say how to work it, so it
    // needs no sentence. Checked, the names left over stay where they were, so nothing rises.
    return VStack(alignment: .leading, spacing: 16) {
      if !unplaced.isEmpty {
        // Each name as wide as its words, so a long one stays on one line beside the others.
        FlowLayout {
          ForEach(unplaced, id: \.self) { name in
            nameTile(name, activeNumber: activeNumber)
          }
        }
      }

      VStack(spacing: 8) {
        ForEach(fields.slots, id: \.key) { slot in
          slotRow(slot)
        }
      }
    }
  }

  private func nameTile(_ name: String, activeNumber: String?) -> some View {
    Button {
      if let activeNumber {
        place(name, on: activeNumber)
      }
    } label: {
      let chip = HStack(spacing: 6) {
        Image(systemName: "line.3.horizontal")
          .foregroundStyle(.mutedForeground)
        Text(name)
          .typeWeight(.medium)
      }

      // Checked, a left-over name loses its handle and keeps its chip's width, centered in it.
      if isChecked {
        chip.hidden().overlay { Text(name).typeWeight(.medium) }
      } else {
        chip
      }
    }
    .buttonStyle(
      ActivityTileStyle(
        mark: isChecked || activeNumber == nil ? .dimmed : .plain, cornerRadius: Radius.lg)
    )
    .disabled(isChecked)
    .draggable(ActivityDragItem(id: name))
    .accessibilityLabel(
      activeNumber.map {
        Text(
          "Put \(name) on spot \($0)", tableName: "Activities")
      } ?? Text(verbatim: name)
    )
    .accessibilityActions {
      ForEach(fields.slots, id: \.key) { slot in
        Button {
          place(name, on: slot.key)
        } label: {
          Text(
            "Put on spot \(slot.key)", tableName: "Activities",
            comment: "VoiceOver action that puts a name on a numbered spot")
        }
      }
    }
  }

  private func slotRow(_ slot: (key: String, label: String)) -> some View {
    let placed = placements[slot.key]
    let isActive = !isChecked && activeKey == slot.key
    let state: DiagramSpotState =
      isChecked
      ? (placed == slot.label ? .right : .wrong)
      : isActive ? .active : placed == nil ? .empty : .filled

    return Button {
      select(slot.key)
    } label: {
      HStack(spacing: 12) {
        DiagramSpotNumber(number: slot.key, state: state)

        Group {
          if isChecked {
            // The name keeps its weight, so it wraps as it did before the check.
            let name = Text(placed ?? "—")
              .typeWeight(.medium)
              .strikethrough(state == .wrong)
              .foregroundStyle(state == .wrong ? Color.mutedForeground : Color(.foreground))

            if state == .wrong {
              let correction = Text(slot.label)
                .typeWeight(.semibold)
                .foregroundStyle(.successText)

              // The right name beside the struck one, or on its own line under it where the two
              // don't fit on the spot's line: only then does the row grow.
              ViewThatFits(in: .horizontal) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                  name
                  correction
                }

                VStack(alignment: .leading, spacing: 2) {
                  name
                  correction
                }
              }
            } else {
              name
            }
          } else if let placed {
            Text(placed)
              .typeWeight(.medium)
          } else if isActive {
            Text(
              "Pick a name", tableName: "Activities"
            )
            .foregroundStyle(.mutedForeground)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        if state == .right {
          Image(systemName: "checkmark")
            .fontWeight(.semibold)
            .foregroundStyle(.successText)
            .accessibilityHidden(true)
        } else if state == .filled {
          Image(systemName: "xmark")
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .buttonStyle(DiagramSpotStyle(state: state))
    .disabled(isChecked)
    .overlay {
      if targetedKey == slot.key {
        RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(.primary, lineWidth: 2)
      }
    }
    .dropDestination(for: ActivityDragItem.self) { dropped, _ in
      guard !isChecked, let name = dropped.first?.id, names.contains(name) else {
        return false
      }

      place(name, on: slot.key)
      return true
    } isTargeted: { isTargeted in
      targetedKey = isTargeted ? slot.key : (targetedKey == slot.key ? nil : targetedKey)
    }
    .accessibilityLabel(slotLabel(slot, placed: placed, isRight: placed == slot.label))
    .accessibilityAddTraits(isActive ? .isSelected : [])
  }

  private func slotLabel(_ slot: (key: String, label: String), placed: String?, isRight: Bool)
    -> Text
  {
    if isChecked {
      return isRight
        ? Text(
          "Spot \(slot.key): \(slot.label), right", tableName: "Activities",
          comment: "VoiceOver after the check: a spot the learner named right")
        : Text(
          "Spot \(slot.key): your answer \(placed ?? ""), correct answer \(slot.label)",
          tableName: "Activities",
          comment: "VoiceOver after the check: a spot the learner named wrong")
    }

    return placed.map {
      Text(
        "Spot \(slot.key): \($0)", tableName: "Activities",
        comment: "VoiceOver: a numbered spot and its name")
    }
      ?? Text(
        "Spot \(slot.key): empty", tableName: "Activities")
  }

  private func select(_ key: String) {
    guard let name = placements[key] else {
      activeKey = key
      return
    }

    placements[key] = nil
    activeKey = key
    context.setAnswer(answer(placements))
    announcePolitely(
      String(
        localized: "\(name) taken off.", table: "Activities"))
  }

  private func place(_ name: String, on key: String) {
    guard !isChecked else {
      return
    }

    // A name already on another spot moves; the one it replaces goes back to the bank.
    var next = placements.filter { $0.key != key && $0.value != name }
    next[key] = name
    placements = next
    activeKey = Self.nextEmpty(after: key, placements: next, fields: fields)
    context.setAnswer(answer(next))
    announcePolitely(
      String(
        localized: "\(name) on spot \(key).", table: "Activities"))
  }

  private func answer(_ placements: [String: String]) -> ActivityAnswer? {
    fields.slots.allSatisfy { placements[$0.key] != nil } ? .assignment(placements) : nil
  }

  private static func nextEmpty(
    after: String?, placements: [String: String], fields: LabeledDiagramFields
  )
    -> String?
  {
    let keys = fields.slots.map(\.key)
    let start = after.flatMap { keys.firstIndex(of: $0) }.map { $0 + 1 } ?? 0
    let rotated = Array(keys[start...] + keys[..<start])
    return rotated.first { placements[$0] == nil }
  }

  private var key: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(fields.slots, id: \.key) { slot in
        HStack(spacing: 12) {
          DiagramSpotNumber(number: slot.key, state: .filled)
          Text(slot.label)
            .typeWeight(.medium)
        }
        .frame(minHeight: 32)
        .accessibilityElement(children: .combine)
      }
    }
  }
}

/// Main's `SpotState`: where a spot stands, which its number and its box both show.
private enum DiagramSpotState {
  case empty, active, filled, right, wrong
}

/// Main's `SpotNumber`: the spot's number on a disc, its state at a glance.
private struct DiagramSpotNumber: View {
  let number: String
  let state: DiagramSpotState

  var body: some View {
    Text(verbatim: number)
      .typeStyle(.note.weight(.semibold).monospacedDigit())
      .foregroundStyle(foreground)
      .frame(width: 24, height: 24)
      .background(background, in: .circle)
      .overlay {
        switch state {
        case .empty:
          Circle().strokeBorder(Color(.foreground).opacity(0.7), lineWidth: 2)
        case .active:
          Circle().strokeBorder(Color.vizAccent.opacity(0.3), lineWidth: 4).padding(-4)
        default:
          EmptyView()
        }
      }
      .scaleEffect(state == .active ? 1.1 : 1)
      .accessibilityHidden(true)
  }

  private var background: Color {
    switch state {
    case .empty: Color(.background)
    case .active: .vizAccent
    case .filled: Color(.foreground)
    case .right: .successText
    case .wrong: .destructiveText
    }
  }

  private var foreground: Color {
    switch state {
    case .empty: Color(.foreground)
    case .wrong: .white
    default: Color(.background)
    }
  }
}

/// Main's spot box: dashed while empty, the working teal line on the spot being named, and the
/// verdict's ring once checked, each drawn inside it so nothing moves.
private struct DiagramSpotStyle: ButtonStyle {
  let state: DiagramSpotState

  @ViewBuilder
  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
    let label = configuration.label
      .typeStyle(.body)
      .foregroundStyle(Color(.foreground))
      .multilineTextAlignment(.leading)
      // A tile's padding, so a one-line spot is 44pt by its own content and a correction that
      // wraps grows it by exactly its line.
      .padding(.horizontal, 12)
      .padding(.vertical, 10)
      .frame(minHeight: 44)
      .contentShape(shape)

    switch state {
    case .empty:
      label.overlay(
        shape.strokeBorder(Color.input, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
    case .active:
      label
        .background(Color.vizAccentSoft.opacity(0.4), in: shape)
        .overlay(shape.strokeBorder(Color.vizAccent, lineWidth: 2))
    case .filled:
      label
        .background(configuration.isPressed ? Color.muted : Color(.background), in: shape)
        .overlay(shape.strokeBorder(Color.input, lineWidth: 1))
    case .right:
      label.answerSurface(.right)
    case .wrong:
      label.answerSurface(.wrong)
    }
  }
}

/// Main's `LabeledDiagramExplain`: why each name the learner mixed up belongs on the other spot.
private struct LabeledDiagramExplain: View {
  let mixUps: [LabeledDiagramFields.SpotMixUp]

  var body: some View {
    ActivityExplainLines {
      ForEach(mixUps, id: \.key) { mixUp in
        ActivityExplainLine {
          Text(mixUp.key)
            .typeStyle(.body.weight(.semibold).monospaced())
            .foregroundStyle(.destructiveText)
        } title: {
          Text(Self.correction(mixUp))
            .accessibilityLabel(Text(verbatim: Self.spoken(mixUp)))
        } note: {
          LessonRichText(mixUp.feedback)
        }
      }
    }
  }

  private static func correction(_ mixUp: LabeledDiagramFields.SpotMixUp) -> AttributedString {
    var placed = AttributedString(mixUp.placed)
    placed.strikethroughStyle = .single
    placed.foregroundColor = .mutedForeground
    return placed + AttributedString(" " + mixUp.label)
  }

  private static func spoken(_ mixUp: LabeledDiagramFields.SpotMixUp) -> String {
    let yours = String(localized: "Your answer: \(mixUp.placed)", table: "Activities")
    let right = String(localized: "Correct answer: \(mixUp.label)", table: "Activities")
    return "\(yours) \(right)"
  }
}
