import SwiftUI

struct MarkedExcerpt: View {
  typealias Passage = SourceComparisonFields.Passage
  let excerpt: String
  let passages: [Passage]
  let marked: [String]
  let checked, showUnmarked: Bool
  let toggle: (String) -> Void

  var body: some View {
    TappableText(pieces: pieces)
  }

  private var pieces: [TappableText.Piece] {
    let segments = ExcerptSegment.split(excerpt, passages: passages)
    func room(_ index: Int) -> CGFloat {
      guard segments.indices.contains(index) else { return 10 }
      let neighbor = segments[index]
      return neighbor.passageId == nil
        && (neighbor.text.contains("\n")
          || neighbor.text.trimmingCharacters(in: .whitespaces).utf16.count >= 2)
        ? 10 : 0
    }

    return segments.enumerated().map { index, segment in
      var text = AttributedString(segment.text)
      guard let passage = passages.first(where: { $0.id == segment.passageId }),
        showUnmarked || passage.isTarget || marked.contains(passage.id)
      else { return .init(text: text) }
      let selected = marked.contains(passage.id)

      if selected {
        text.swiftUI.backgroundColor =
          checked
          ? (passage.isTarget ? Color.success : Color.destructive).opacity(0.15) : .selectedTint
      } else if checked && passage.isTarget {
        text.swiftUI.underlineStyle = Text.LineStyle(pattern: .dash, color: .successText)
      } else {
        text.swiftUI.underlineStyle = Text.LineStyle(pattern: .dot, color: .vizAccent)
      }

      if checked {
        return .init(text: text, badge: selected ? AnyView(badge(passage)) : nil)
      }

      let isShort = passage.text.utf16.count <= 3
      return .init(
        text: text,
        press: .init(
          label: label(passage, selected: selected), isSelected: selected,
          leading: isShort ? room(index - 1) : 0, trailing: isShort ? room(index + 1) : 0
        ) { toggle(passage.id) })
    }
  }

  private func label(_ passage: Passage, selected: Bool) -> Text {
    let name =
      passages.filter { $0.text == passage.text }.count > 1
      ? "\(passage.text) \((passage.occurrence ?? 1).formatted())" : passage.text
    return selected
      ? Text(
        "Unmark: \(name)", tableName: "Activities",
        comment: "VoiceOver action that unmarks a passage of a source")
      : Text(
        "Mark: \(name)", tableName: "Activities",
        comment: "VoiceOver action that marks a passage of a source")
  }

  private func badge(_ passage: Passage) -> some View {
    Image(systemName: passage.isTarget ? "checkmark.circle.fill" : "xmark.circle.fill")
      .symbolRenderingMode(.palette)
      .foregroundStyle(Color(.background), passage.isTarget ? Color.success : .destructive)
      .typeStyle(.meta)
      .accessibilityHidden(true)
  }
}
