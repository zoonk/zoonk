import SwiftUI

extension ActivityRenderer {
  static let categorize = ActivityRenderer(
    template: "categorize", showsSortedBoard: true,
    mistakeReason: { content, answer in
      guard let fields = try? content.fields(as: CategorizeFields.self),
        case .assignment(let expected) = fields.expected, let pairs = answer.pairs
      else { return nil }
      return fields.items.first(where: { pairs[$0.id] != expected[$0.id] }).map {
        let card = String(
          localized: "“\($0.text)”", table: "Activities",
          comment: "A quoted card in the explanation of a missed placement")
        return "\(card) \($0.why)"
      }
    },
    expected: { $0.expected },
    explain: { (checked: ActivityChecked, fields: CategorizeFields) in
      guard !checked.isCorrect, case .assignment(let expected) = fields.expected else {
        return nil
      }

      return AnyView(
        CategorizeExplain(
          fields: fields, expected: expected, placements: checked.answer?.pairs ?? [:]))
    },
    canvas: { context, fields in
      CategorizeCanvas(fields: fields, context: context)
    }
  )
}

private struct CategorizeCanvas: View {
  private enum Focus: Hashable {
    case undo
    case heading(String)
    case group(String)
    case card(String)
  }

  let fields: CategorizeFields
  let context: ActivityCanvasContext
  private let items: [CategorizeFields.Item]

  @ActivityState private var sorting: CategorizeSorting
  @FocusState private var focus: Focus?
  @AccessibilityFocusState private var voiceOverFocus: Focus?
  @State private var targetedGroupId: String?
  @State private var showsSorted = false
  @ScaledMetric(relativeTo: .footnote) private var trailingWidth = 18.0

  init(fields: CategorizeFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    items = fields.shuffledItems
    _sorting = ActivityState(
      wrappedValue: CategorizeSorting(placements: context.answer?.pairs ?? [:]), "sorting")
  }

  private var expectedPairs: [String: String]? {
    guard case .checked = context.phase, case .assignment(let pairs) = fields.expected else {
      return nil
    }

    return pairs
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      if expectedPairs == nil, let card = sorting.cardInHand(from: items) {
        dealing(card)
      } else {
        ForEach(fields.groups) { group in
          sortedGroup(group, isFirst: group.id == fields.groups.first?.id) { item in
            if let expectedPairs {
              checkedRow(
                item, isRight: expectedPairs[item.id] == group.id,
                correction: fields.correction(for: item, placedIn: group.id))
            } else {
              movableRow(item, from: group)
            }
          }
        }
      }
    }
    .announcesStatus(score)
  }

  private var score: String? {
    expectedPairs.map {
      let right =
        items.count
        - CategorizePlacements.misplaced(items, expected: $0, placements: sorting.placements).count
      return String(
        localized: "\(right) of \(items.count) in the right group", table: "Activities",
        locale: .appLanguage)
    }
  }

  private func sortedCount(_ sorted: Int) -> Text {
    Text(
      "\(sorted) of \(items.count) sorted", tableName: "Activities",
      comment: "Progress while sorting: how many of the cards already have a group.")
  }

  private func dealing(_ card: CategorizeFields.Item) -> some View {
    let sorted = items.count - CategorizePlacements.unplaced(items, sorting.placements).count
    let label = ActivityCaption(sortedCount(sorted))
    return VStack(alignment: .leading, spacing: 0) {
      Group {
        if sorted > 0 {
          VStack(alignment: .leading, spacing: 0) {
            Button {
              showsSorted.toggle()
            } label: {
              HStack(spacing: 6) {
                Image(systemName: "arrowtriangle.right.fill")
                  .typeStyle(.small)
                  .imageScale(.small)
                  .foregroundStyle(.mutedForeground)
                  .rotationEffect(.degrees(showsSorted ? 90 : 0))
                label
              }
              .frame(minHeight: 44)
              .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(showsSorted ? .isSelected : [])

            if showsSorted {
              VStack(alignment: .leading, spacing: 4) {
                ForEach(fields.groups) { group in
                  let placed = items.filter { sorting.placements[$0.id] == group.id }
                  if !placed.isEmpty {
                    LessonRichText(group.label).typeStyle(.body.weight(.semibold))
                      .padding(.top, 8)
                    ForEach(placed) { item in
                      LessonRichText(item.text).typeStyle(.body)
                    }
                  }
                }
              }
              .frame(maxWidth: .infinity, alignment: .leading)
            }
          }
        } else {
          label.frame(minHeight: 44)
        }
      }
      .padding(.bottom, 8)

      dealtCard(card)

      ViewThatFits(in: .horizontal) {
        HStack(alignment: .firstTextBaseline) {
          question
          Spacer(minLength: 8)
          undoButton
        }

        VStack(alignment: .leading, spacing: 0) {
          question
            .padding(.top, 8)
          undoButton
        }
      }

      VStack(spacing: 10) {
        ForEach(Array(fields.groups.enumerated()), id: \.element.id) { index, group in
          groupButton(group, index: index, card: card)
        }
      }
    }
  }

  /// Every card is stacked in the box, so it is as tall as the tallest one and the groups under it
  /// never move while dealing.
  private func dealtCard(_ card: CategorizeFields.Item) -> some View {
    HStack(spacing: 12) {
      Image(systemName: "line.3.horizontal")
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      ZStack(alignment: .leading) {
        ForEach(items) { item in
          LessonRichText(item.text)
            .frame(maxWidth: .infinity, alignment: .leading)
            .opacity(item.id == card.id ? 1 : 0)
            .accessibilityHidden(item.id != card.id)
        }
      }
      // Main's card: one step under the question it sorts for.
      .typeStyle(.lessonText.weight(.medium))
    }
    .multilineTextAlignment(.leading)
    .padding()
    .activityBox()
    .draggable(ActivityDragItem(id: card.id))
  }

  private var question: some View {
    Text(
      "Which group does it belong in?", tableName: "Activities",
      comment: "Under the card being sorted, above the groups to choose from."
    )
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }

  /// Always laid out, so it appearing after the first card moves nothing.
  private var undoButton: some View {
    let canUndo = !sorting.history.isEmpty

    return Button(action: undo) {
      Label {
        Text(
          "Undo", tableName: "Activities")
      } icon: {
        Image(systemName: "arrow.uturn.backward")
      }
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.borderless)
    .typeStyle(.body)
    .opacity(canUndo ? 1 : 0)
    .disabled(!canUndo)
    .accessibilityHidden(!canUndo)
    .focused($focus, equals: .undo)
    .accessibilityFocused($voiceOverFocus, equals: .undo)
  }

  /// One button, the preview inside it included, so nothing in it can take its tap.
  private func groupButton(_ group: CategorizeFields.Group, index: Int, card: CategorizeFields.Item)
    -> some View
  {
    Button {
      sort(card, into: group)
    } label: {
      VStack(alignment: .leading, spacing: 4) {
        LessonRichText(group.label)
        LessonRichText(group.rule)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        preview(group)
      }
    }
    .buttonStyle(LessonOptionStyle(mark: targetedGroupId == group.id ? .selected : .plain))
    .modifier(PickKey(index: index))
    .dropDestination(for: ActivityDragItem.self) { dropped, _ in
      // A number key may have sorted the dragged card already; never sort the next one.
      guard let inHand = sorting.cardInHand(from: items), dropped.first?.id == inHand.id else {
        return false
      }

      sort(inHand, into: group)
      return true
    } isTargeted: { isTargeted in
      if isTargeted {
        targetedGroupId = group.id
      } else if targetedGroupId == group.id {
        targetedGroupId = nil
      }
    }
    .focused($focus, equals: .group(group.id))
    .accessibilityFocused($voiceOverFocus, equals: .group(group.id))
    // Named by what it shows, so Voice Control's "Tap <label>" finds it.
    .accessibilityLabel(Text(verbatim: LessonRichText.spoken(group.label)))
    .accessibilityHint(Text(verbatim: LessonRichText.spoken(group.rule)))
  }

  /// A plain chip sizes the row before the group's first card, and math in a card (raised or
  /// lowered text) can't make it taller, so no group shifts the ones under it.
  private func preview(_ group: CategorizeFields.Group) -> some View {
    let sorted = sorting.history.filter { sorting.placements[$0] == group.id }
    let latest = items.first { $0.id == sorted.last }

    return Text(verbatim: " ")
      .previewChip()
      .frame(maxWidth: .infinity, alignment: .leading)
      .hidden()
      .overlay(alignment: .leading) {
        if let latest {
          HStack(spacing: 6) {
            LessonRichText(latest.text)
              .lineLimit(1)
              .previewChip()

            if sorted.count > 1 {
              Text(
                "+\(sorted.count - 1)", tableName: "Activities",
                comment: "On a group: how many more cards are in it besides the one shown"
              )
              .monospacedDigit()
              .foregroundStyle(.mutedForeground)
              .previewChip()
              .fixedSize()
            }
          }
        }
      }
      .typeStyle(.note)
      .padding(.top, 4)
      .accessibilityHidden(true)
  }

  private func sortedGroup<Row: View>(
    _ group: CategorizeFields.Group, isFirst: Bool,
    @ViewBuilder row: @escaping (CategorizeFields.Item) -> Row
  ) -> some View {
    let inGroup = items.filter { sorting.placements[$0.id] == group.id }

    return VStack(alignment: .leading, spacing: 10) {
      VStack(alignment: .leading, spacing: 2) {
        LessonRichText(group.label)
          .typeStyle(.shortReading.weight(.medium))
          .accessibilityElement(children: .combine)
          .accessibilityAddTraits(.isHeader)
          .accessibilityFocused($voiceOverFocus, equals: .heading(group.id))
        LessonRichText(group.rule)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      .focusable(isFirst && expectedPairs == nil)
      .focused($focus, equals: .heading(group.id))

      if inGroup.isEmpty {
        Text(
          "No cards here", tableName: "Activities",
          comment: "A group that holds no cards once every card is sorted."
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      } else {
        VStack(spacing: 0) {
          ForEach(inGroup) { item in
            if item.id != inGroup.first?.id {
              RowDivider()
            }

            row(item)
          }
        }
        .clipShape(.rect(cornerRadius: Radius.lg))
        .padding(.horizontal, -12)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func movableRow(_ item: CategorizeFields.Item, from group: CategorizeFields.Group)
    -> some View
  {
    Menu {
      Section {
        ForEach(fields.groups.filter { $0.id != group.id }) { other in
          Button {
            move(item, to: other)
          } label: {
            LessonRichText(other.label)
              .accessibilityLabel(LessonRichText.spoken(other.label))
          }
        }
      } header: {
        Text(
          "Move to", tableName: "Activities",
          comment: "Title of the menu that moves a sorted card to another group.")
      }
    } label: {
      row(item) {
        Image(systemName: "chevron.up.chevron.down")
          .foregroundStyle(.secondary)
      }
    }
    .buttonStyle(.plain)
    .focused($focus, equals: .card(item.id))
    .accessibilityFocused($voiceOverFocus, equals: .card(item.id))
  }

  private func checkedRow(
    _ item: CategorizeFields.Item, isRight: Bool, correction: String?
  ) -> some View {
    let mark: ActivityTileMark = isRight ? .right : .wrong
    let color: Color = isRight ? .success : .destructive

    return row(item, correction: correction) {
      if let symbol = mark.symbol {
        Image(systemName: symbol)
          .fontWeight(.semibold)
          .foregroundStyle(isRight ? Color.successText : Color.destructiveText)
      }
    }
    .background(color.opacity(0.09), in: .rect)
    .accessibilityElement(children: .combine)
    .accessibilityValue(
      correction.map {
        Text(
          "belongs in \(LessonRichText.spoken($0))", tableName: "Activities",
          comment:
            "VoiceOver suffix after a sorting card's text when it is in the wrong group. The placeholder is the correct group's name."
        )
      } ?? mark.verdict ?? Text(verbatim: ""))
  }

  private func row<Trailing: View>(
    _ item: CategorizeFields.Item, correction: String? = nil,
    @ViewBuilder trailing: () -> Trailing
  ) -> some View {
    let destination = ZStack(alignment: .topLeading) {
      // Sizing every card for the longest label keeps the board still without giving away a match.
      ForEach(fields.groups) { group in
        correctionLine(group.label).hidden()
      }
      if let correction {
        correctionLine(correction)
      }
    }
    .accessibilityHidden(true)

    return HStack(alignment: .firstTextBaseline, spacing: 8) {
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 10) {
          LessonRichText(item.text)
          destination
        }
        VStack(alignment: .leading, spacing: 4) {
          LessonRichText(item.text)

          destination
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      // One box for the menu's mark and the check's, so a check rewraps nothing.
      trailing()
        .typeStyle(.note)
        .frame(width: trailingWidth)
        .accessibilityHidden(true)
    }
    .typeStyle(.body)
    .multilineTextAlignment(.leading)
    .padding(.horizontal, 12)
    .padding(.vertical, 10)
    .frame(minHeight: 44)
    .contentShape(.rect)
  }

  private func correctionLine(_ label: String) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 4) {
      Image(systemName: "arrow.right")
      LessonRichText(label)
    }
    .typeStyle(.note)
    .foregroundStyle(.successText)
  }

  private func sort(_ card: CategorizeFields.Item, into group: CategorizeFields.Group) {
    sorting.sort(card.id, into: group.id)
    context.setAnswer(CategorizePlacements.answer(items, sorting.placements))

    let item = LessonRichText.spoken(card.text)
    let label = LessonRichText.spoken(group.label)

    if let next = sorting.cardInHand(from: items) {
      announcePolitely(
        String(
          localized: "\(item) is in \(label). Next: \(LessonRichText.spoken(next.text)).",
          table: "Activities",
          comment:
            "Read by screen readers after a card is sorted; {next} is the card to sort now."))
    } else {
      announcePolitely(
        String(
          localized: "\(item) is in \(label).", table: "Activities"))

      // The group or Undo that had focus is gone.
      let heading = fields.groups.first.map { Focus.heading($0.id) }

      if focus != nil {
        focus = heading
      }

      if voiceOverFocus != nil {
        voiceOverFocus = heading
      }
    }
  }

  private func undo() {
    guard let itemId = sorting.undo(), let item = items.first(where: { $0.id == itemId }) else {
      return
    }

    announcePolitely(
      String(
        localized: "Took back \(LessonRichText.spoken(item.text)).", table: "Activities",
        comment: "Read by screen readers after Undo: this card is back to be sorted again."))

    if sorting.history.isEmpty, let first = fields.groups.first {
      if focus == .undo {
        focus = .group(first.id)
      }

      if voiceOverFocus == .undo {
        voiceOverFocus = .group(first.id)
      }
    }
  }

  private func move(_ item: CategorizeFields.Item, to group: CategorizeFields.Group) {
    sorting.move(item.id, to: group.id)
    context.setAnswer(CategorizePlacements.answer(items, sorting.placements))
    announcePolitely(
      String(
        localized:
          "\(LessonRichText.spoken(item.text)) is in \(LessonRichText.spoken(group.label)).",
        table: "Activities"))

    // The row is drawn anew in its new group, so focus follows it there.
    if focus != nil {
      focus = .card(item.id)
    }

    voiceOverFocus = .card(item.id)
  }
}

extension View {
  fileprivate func previewChip() -> some View {
    padding(.horizontal, 8)
      .padding(.vertical, 3)
      .activityBox(cornerRadius: Radius.sm)
  }
}

/// Main's `CategorizeExplain`: the group each misplaced card belongs in, and why.
private struct CategorizeExplain: View {
  let fields: CategorizeFields
  let expected: [String: String]
  let placements: [String: String]

  var body: some View {
    ActivityExplainLines {
      ForEach(
        CategorizePlacements.misplaced(
          fields.shuffledItems, expected: expected, placements: placements)
      ) { item in
        let group = fields.groups.first { $0.id == expected[item.id] }?.label ?? ""

        ActivityExplainLine {
          Text(
            "\(LessonRichText.spoken(item.text)) belongs in \(LessonRichText.spoken(group)).",
            tableName: "Activities", comment: "After the check: where a misplaced item goes")
        } note: {
          LessonRichText(item.why)
        }
      }
    }
  }
}
