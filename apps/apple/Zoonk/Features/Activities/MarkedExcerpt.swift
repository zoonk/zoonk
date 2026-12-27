import SwiftUI

struct MarkedExcerpt: View {
  typealias Passage = SourceComparisonFields.Passage
  private struct Piece: TextAttribute {
    let index: Int
    let passage: Passage?
    let leading, trailing: CGFloat
  }
  let excerpt: String
  let passages: [Passage]
  let marked: [String]
  let checked, showUnmarked: Bool
  let toggle: (String) -> Void

  var body: some View {
    let segments = ExcerptSegment.split(excerpt, passages: passages)
    // While marking, VoiceOver reads the passage piece by piece, each markable word as its button
    // where it stands; once checked, it reads whole.
    text(segments)
      .accessibilityLabel(Text(verbatim: excerpt))
      .accessibilityHidden(!checked)
      .overlayPreferenceValue(Text.LayoutKey.self) { layouts in
        if let first = layouts.first {
          GeometryReader { proxy in
            let origin = proxy[first.origin]
            let runs = first.layout.flatMap { line in
              line.compactMap { run in
                run[Piece.self].map {
                  ($0, run.typographicBounds.rect.offsetBy(dx: origin.x, dy: origin.y))
                }
              }
            }
            ZStack(alignment: .topLeading) {
              ForEach(segments.indices, id: \.self) { index in
                let pieces = runs.filter { $0.0.index == index }
                if let piece = pieces.first?.0 {
                  self.piece(piece, text: segments[index].text, rects: pieces.map(\.1))
                    .accessibilitySortPriority(Double(segments.count - index))
                }
              }
            }
            .accessibilityElement(children: .contain)
            .accessibilityHidden(checked)
          }
        }
      }
  }

  private func text(_ segments: [ExcerptSegment]) -> Text {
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
      else {
        let plain = Text(part).customAttribute(
          Piece(index: index, passage: nil, leading: 0, trailing: 0))
        return Text("\(result)\(plain)")
      }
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
        Piece(
          index: index, passage: passage, leading: short ? room(index - 1) : 0,
          trailing: short ? room(index + 1) : 0))
      return Text("\(result)\(word)")
    }
  }

  @ViewBuilder private func piece(_ piece: Piece, text: String, rects: [CGRect]) -> some View {
    let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if let passage = piece.passage {
      ForEach(rects.indices, id: \.self) { index in
        control(passage, piece: piece, rect: rects[index])
      }
    } else if !words.isEmpty, let first = rects.first {
      let bounds = rects.dropFirst().reduce(first) { $0.union($1) }
      Color.clear
        .frame(width: bounds.width, height: bounds.height)
        .position(x: bounds.midX, y: bounds.midY)
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: words))
        .accessibilityAddTraits(.isStaticText)
    }
  }

  @ViewBuilder private func control(_ passage: Passage, piece: Piece, rect: CGRect) -> some View {
    let selected = marked.contains(passage.id)
    if !checked {
      let name =
        passages.filter { $0.text == passage.text }.count > 1
        ? "\(passage.text) \((passage.occurrence ?? 1).formatted())" : passage.text
      Button {
        toggle(passage.id)
      } label: {
        Color.clear.frame(
          width: rect.width + piece.leading + piece.trailing, height: rect.height + 10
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
        .position(x: rect.midX + (piece.trailing - piece.leading) / 2, y: rect.midY)
    } else if selected {
      Image(systemName: passage.isTarget ? "checkmark.circle.fill" : "xmark.circle.fill")
        .symbolRenderingMode(.palette)
        .foregroundStyle(Color(.background), passage.isTarget ? Color.success : .destructive)
        .typeStyle(.meta).position(x: rect.maxX, y: rect.maxY)
        .accessibilityHidden(true)
    }
  }
}
