import SwiftUI

/// A text whose parts can be pressed where they stand, across the lines they wrap on. VoiceOver
/// reads it piece by piece, each part to press as a button in its place, and whole once nothing can
/// be pressed.
struct TappableText: View {
  struct Press {
    let label: Text
    var value = Text(verbatim: "")
    var isSelected = false
    /// Room past each end of the words, for a part too short for a finger.
    var leading: CGFloat = 0
    var trailing: CGFloat = 0
    let action: () -> Void
  }

  struct Piece {
    var text: AttributedString
    var press: Press?
    /// Drawn at the end of its last line.
    var badge: AnyView?
  }

  private struct PieceIndex: TextAttribute {
    let value: Int
  }

  let pieces: [Piece]

  private var isLive: Bool { pieces.contains { $0.press != nil } }

  var body: some View {
    pieces.enumerated().reduce(Text(verbatim: "")) { result, item in
      let piece = Text(item.element.text).customAttribute(PieceIndex(value: item.offset))
      return Text("\(result)\(piece)")
    }
    .accessibilityLabel(Text(verbatim: pieces.map { String($0.text.characters) }.joined()))
    .accessibilityHidden(isLive)
    .overlayPreferenceValue(Text.LayoutKey.self) { layouts in
      if let first = layouts.first {
        GeometryReader { place in
          let origin = place[first.origin]
          let runs = first.layout.flatMap { line in
            line.compactMap { run in
              run[PieceIndex.self].map {
                ($0.value, run.typographicBounds.rect.offsetBy(dx: origin.x, dy: origin.y))
              }
            }
          }

          ZStack(alignment: .topLeading) {
            ForEach(pieces.indices, id: \.self) { index in
              over(pieces[index], rects: runs.filter { $0.0 == index }.map(\.1))
                .accessibilitySortPriority(Double(pieces.count - index))
            }
          }
          .accessibilityElement(children: .contain)
          .accessibilityHidden(!isLive)
        }
      }
    }
  }

  @ViewBuilder
  private func over(_ piece: Piece, rects: [CGRect]) -> some View {
    let words = String(piece.text.characters).trimmingCharacters(in: .whitespacesAndNewlines)

    if let press = piece.press {
      ForEach(rects.indices, id: \.self) { index in
        control(press, rect: rects[index])
          // One part, however many lines it takes.
          .accessibilityHidden(index > 0)
      }
    } else if !words.isEmpty, let first = rects.first {
      let bounds = rects.dropFirst().reduce(first) { $0.union($1) }
      Color.clear
        .frame(width: bounds.width, height: bounds.height)
        .position(x: bounds.midX, y: bounds.midY)
        .allowsHitTesting(false)
        .accessibilityElement()
        .accessibilityLabel(Text(verbatim: words))
        .accessibilityAddTraits(.isStaticText)
    }

    if let badge = piece.badge, let last = rects.last {
      badge.position(x: last.maxX, y: last.maxY)
    }
  }

  private func control(_ press: Press, rect: CGRect) -> some View {
    Button(action: press.action) {
      Color.clear
        .frame(width: rect.width + press.leading + press.trailing, height: rect.height + 10)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(press.label)
    .accessibilityValue(press.value)
    .accessibilityAddTraits(press.isSelected ? .isSelected : [])
    .position(x: rect.midX + (press.trailing - press.leading) / 2, y: rect.midY)
  }
}
