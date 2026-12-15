import SwiftUI

/// Where a checked step belongs, and where the learner had put it (1-based, nil when they hadn't).
/// A check that keeps the right order back (a checkpoint until it ends) marks no step.
struct OrderStepCheck: Hashable {
  let position: Int
  let had: Int?
  var isRevealed = true

  var isRight: Bool { had == position }

  static func held(at position: Int) -> OrderStepCheck {
    OrderStepCheck(position: position, had: position, isRevealed: false)
  }
}

struct OrderSteps<ID: Hashable & LosslessStringConvertible>: View {
  let order: [ID]
  @Binding var selectedId: ID?
  let text: (ID) -> String?
  var icon: (ID) -> String? = { _ in nil }
  /// After the check, `order` is the right order and each step says where the learner had it: the
  /// steps slide into place in rows that keep their size, and the hint keeps its room.
  var checked: ((ID) -> OrderStepCheck?)? = nil
  let onReorder: ([ID]) -> Void

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var targetedId: ID?

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(Array(order.enumerated()), id: \.element) { index, id in
        if let label = text(id) {
          if let check = checked?(id) {
            checkedRow(id, label: label, check: check)
          } else {
            row(id, label: label, index: index)
              .modifier(PickKey(index: index))
              .practiceFocus(index == 0 ? .answer : nil)
          }
        }
      }

      ActivityCaption(
        Text(
          "Drag the steps into order, or tap one and then its place.", tableName: "Activities",
          comment: "Under the steps of a process to put in order")
      )
      .opacity(checked == nil ? 1 : 0)
      .accessibilityHidden(checked != nil)
    }
    .animation(checked == nil || reduceMotion ? nil : .snappy(duration: 0.35), value: order)
  }

  private func checkedRow(_ id: ID, label: String, check: OrderStepCheck) -> some View {
    let mark: ActivityTileMark = !check.isRevealed ? .plain : check.isRight ? .right : .missed

    return Button {
    } label: {
      ProcessStepRow(
        position: check.position, icon: icon(id), mark: mark,
        end: !check.isRevealed ? .had(nil) : check.isRight ? .right : .had(check.had)
      ) {
        LessonRichText(label)
          .typeWeight(.medium)
      }
    }
    .buttonStyle(ActivityTileStyle(mark: mark))
    .disabled(true)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(checkedLabel(check, label: label))
  }

  private func checkedLabel(_ check: OrderStepCheck, label: String) -> Text {
    let spoken = LessonRichText.spoken(label)
    guard check.isRevealed, let had = check.had else {
      return Text(
        "\(check.position). \(spoken)", tableName: "Activities",
        comment: "[numbered-label] VoiceOver: a step's place in the learner's order, then the step")
    }
    if check.isRight {
      return Text(
        "Step \(check.position), where you had it: \(spoken)", tableName: "Activities",
        comment: "VoiceOver: a checked step of a process the learner put in its right place")
    }
    return Text(
      "Step \(check.position), you had it at \(had): \(spoken)",
      tableName: "Activities",
      comment:
        "VoiceOver: a checked step of a process that had to move, with the place the learner gave it"
    )
  }

  private func row(_ id: ID, label: String, index: Int) -> some View {
    let isSelected = selectedId == id

    return Button {
      if let selectedId, selectedId != id {
        move(selectedId, to: index)
      } else {
        selectedId = isSelected ? nil : id
      }
    } label: {
      ProcessStepRow(position: index + 1, icon: icon(id), mark: .plain, end: .handle) {
        LessonRichText(label)
          .typeWeight(.medium)
      }
    }
    .buttonStyle(ActivityTileStyle(mark: isSelected ? .selected : .plain))
    .background {
      if targetedId == id {
        RoundedRectangle(cornerRadius: Radius.option, style: .continuous).fill(.selectedTint)
      }
    }
    .draggable(ActivityDragItem(id: id.description))
    .dropDestination(for: ActivityDragItem.self) { dropped, _ in
      guard let rawId = dropped.first?.id, let id = ID(rawId), order.contains(id) else {
        return false
      }

      move(id, to: index)
      return true
    } isTargeted: { isTargeted in
      if isTargeted {
        targetedId = id
      } else if targetedId == id {
        targetedId = nil
      }
    }
    .accessibilityLabel(
      Text(
        "\(index + 1). \(LessonRichText.spoken(label))", tableName: "Activities",
        comment: "[numbered-label] VoiceOver: a step's place in the learner's order, then the step")
    )
    .accessibilityAddTraits(isSelected ? .isSelected : [])
    .accessibilityActions {
      if index > 0 {
        Button {
          move(id, to: index - 1)
        } label: {
          Text("Move up", tableName: "Activities", comment: "VoiceOver action on a step to order")
        }
      }

      if index < order.count - 1 {
        Button {
          move(id, to: index + 1)
        } label: {
          Text("Move down", tableName: "Activities", comment: "VoiceOver action on a step to order")
        }
      }
    }
  }

  private func move(_ id: ID, to index: Int) {
    guard let from = order.firstIndex(of: id), from != index else {
      selectedId = nil
      return
    }

    var moved = order
    moved.remove(at: from)
    moved.insert(id, at: index)
    selectedId = nil
    onReorder(moved)

    let label = text(id).map { LessonRichText.spoken($0) } ?? ""
    announcePolitely(
      String(
        localized: "\(label) is now step \(index + 1).", table: "Activities",
        locale: .appLanguage, comment: "VoiceOver, after a step of a process moves"))
  }
}

struct ProcessStepRow<Content: View>: View {
  /// What sits at a row's end, in one fixed box so a check swaps it without moving the words.
  enum End {
    case none
    case handle
    case right
    /// The place the learner gave a step that had to move, struck through.
    case had(Int?)
  }

  let position: Int
  let icon: String?
  let mark: ActivityTileMark
  var end: End = .none
  @ViewBuilder let content: Content

  @ScaledMetric(relativeTo: .body) private var endWidth = 22.0

  var body: some View {
    MarkedRow(stackedSpacing: 8) {
      ProcessStepMarks(position: position, icon: icon, mark: mark)
    } content: {
      content
    } end: {
      if hasEnd {
        endMark
          .frame(minWidth: endWidth)
          .accessibilityHidden(true)
      }
    }
  }

  private var hasEnd: Bool {
    if case .none = end { false } else { true }
  }

  @ViewBuilder
  private var endMark: some View {
    switch end {
    case .none:
      EmptyView()
    case .handle:
      Image(systemName: "line.3.horizontal")
        .foregroundStyle(.mutedForeground)
    case .right:
      VerdictMark(result: .right)
        .foregroundStyle(.successText)
    case .had(let had):
      if let had {
        Text(had, format: .number)
          .typeStyle(.note.weight(.semibold).monospaced())
          .strikethrough()
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

private struct ProcessStepMarks: View {
  let position: Int
  let icon: String?
  let mark: ActivityTileMark

  @ScaledMetric(relativeTo: .subheadline) private var badge = 28.0

  var body: some View {
    HStack(spacing: 10) {
      Text(position, format: .number)
        .typeStyle(.note.weight(.semibold).monospaced())
        .foregroundStyle(mark == .plain ? Color(.foreground) : Color(.background))
        .frame(width: badge, height: badge)
        .background(fill, in: .circle)

      if let symbol = ProcessIcons.symbol(for: icon) {
        // In one square box, as Lucide draws every icon, so a wide one (a battery) isn't wider.
        Image(systemName: symbol)
          .resizable()
          .scaledToFit()
          .foregroundStyle(.mutedForeground)
          .frame(width: badge * 0.7, height: badge * 0.7)
          .frame(width: badge)
      }
    }
    .accessibilityHidden(true)
  }

  private var fill: Color {
    switch mark {
    case .right, .missed: .success
    case .wrong: .destructive
    default: Color.muted
    }
  }
}
