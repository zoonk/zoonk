import SwiftUI

struct MarkedExcerpt: View {
  typealias Passage = SourceComparisonFields.Passage
  private struct Mark: TextAttribute {
    let passage: Passage
    let leading, trailing: CGFloat
  }
  let excerpt: String
  let passages: [Passage]
  let marked: [String]
  let checked, showUnmarked: Bool
  let toggle: (String) -> Void

  var body: some View {
    text
      .accessibilityLabel(Text(verbatim: excerpt))
      .overlayPreferenceValue(Text.LayoutKey.self) { layouts in
        if let first = layouts.first {
          GeometryReader { proxy in
            let origin = proxy[first.origin]
            ForEach(Array(first.layout.enumerated()), id: \.offset) { _, line in
              ForEach(Array(line.enumerated()), id: \.offset) { _, run in
                if let mark = run[Mark.self] {
                  control(
                    mark,
                    rect: run.typographicBounds.rect.offsetBy(dx: origin.x, dy: origin.y))
                }
              }
            }
          }
        }
      }
  }

  private var text: Text {
    let segments = ExcerptSegment.split(excerpt, passages: passages)
    func room(_ index: Int) -> CGFloat {
      guard segments.indices.contains(index) else { return 10 }
      let neighbor = segments[index]
      return neighbor.passageId == nil
        && (neighbor.text.contains("\n")
          || neighbor.text.trimmingCharacters(in: .whitespaces).utf16.count >= 2)
        ? 10 : 0
    }
    return segments.enumerated().reduce(Text(verbatim: "")) { result, item in
      let (index, segment) = item
      var part = AttributedString(segment.text)
      guard let passage = passages.first(where: { $0.id == segment.passageId }),
        showUnmarked || passage.isTarget || marked.contains(passage.id)
      else { return Text("\(result)\(Text(part))") }
      if marked.contains(passage.id) {
        part.swiftUI.backgroundColor =
          checked
          ? (passage.isTarget ? Color.success : Color.destructive).opacity(0.15) : .selectedTint
      } else if checked && passage.isTarget {
        part.swiftUI.underlineStyle = Text.LineStyle(pattern: .dash, color: .successText)
      } else {
        part.swiftUI.underlineStyle = Text.LineStyle(pattern: .dot, color: .vizAccent)
      }
      let short = passage.text.utf16.count <= 3
      let word = Text(part).customAttribute(
        Mark(
          passage: passage, leading: short ? room(index - 1) : 0,
          trailing: short ? room(index + 1) : 0))
      return Text("\(result)\(word)")
    }
  }

  @ViewBuilder private func control(_ mark: Mark, rect: CGRect) -> some View {
    let passage = mark.passage
    let selected = marked.contains(passage.id)
    if !checked {
      let name =
        passages.filter { $0.text == passage.text }.count > 1
        ? "\(passage.text) \((passage.occurrence ?? 1).formatted())" : passage.text
      Button {
        toggle(passage.id)
      } label: {
        Color.clear.frame(
          width: rect.width + mark.leading + mark.trailing, height: rect.height + 10
        )
        .contentShape(.rect)
      }.buttonStyle(.plain)
        .accessibilityLabel(
          selected
            ? Text(
              "Unmark: \(name)", tableName: "Activities",
              comment: "VoiceOver action that unmarks a passage of a source")
            : Text(
              "Mark: \(name)", tableName: "Activities",
              comment: "VoiceOver action that marks a passage of a source")
        )
        .accessibilityAddTraits(selected ? .isSelected : [])
        .position(x: rect.midX + (mark.trailing - mark.leading) / 2, y: rect.midY)
    } else if selected {
      Image(systemName: passage.isTarget ? "checkmark.circle.fill" : "xmark.circle.fill")
        .symbolRenderingMode(.palette)
        .foregroundStyle(Color(.background), passage.isTarget ? Color.success : .destructive)
        .typeStyle(.meta).position(x: rect.maxX, y: rect.maxY)
        .accessibilityHidden(true)
    }
  }
}
