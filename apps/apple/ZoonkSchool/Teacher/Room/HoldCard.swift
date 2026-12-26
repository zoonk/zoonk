import SwiftUI

/// A real card held by its lower corners, turned so each letter is up once: the side that's up is the
/// answer.
struct HoldCard: View {
  private static let example = 7
  /// The card and the room its thumbs take around it, in shares of the card's side.
  private static let wide = 1.16
  private static let tall = 1.24
  private static let thumb = 0.13

  private let ink = cardInk(HoldCard.example)

  var body: some View {
    HStack(spacing: 12) {
      ForEach(CardAnswer.allCases, id: \.self) { answer in
        VStack(spacing: 8) {
          Text(verbatim: letter(of: answer.rawValue)).typeStyle(.rowTitle)
          Canvas { context, size in
            let side = size.width / Self.wide
            context.translateBy(x: side * 0.08, y: side * 0.04)
            var card = context
            card.translateBy(x: side / 2, y: side / 2)
            card.rotate(by: .degrees(-90 * Double(answer.rawValue)))
            card.translateBy(x: -side / 2, y: -side / 2)
            draw(&card, side)
            for middle in [0.04, 0.96] { thumb(&context, middle * side, side) }
          }
          .aspectRatio(Self.wide / Self.tall, contentMode: .fit)
        }
      }
    }
    .frame(maxWidth: 420)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "A card held up in four ways. The letter at the top is the answer: A, B, C or D.",
        tableName: "Teacher"))
  }

  private func draw(_ context: inout GraphicsContext, _ side: Double) {
    let cut = side * cardCut
    let shape = Path { path in
      path.addLines([
        CGPoint(x: cut, y: 0), CGPoint(x: side, y: 0), CGPoint(x: side, y: side),
        CGPoint(x: 0, y: side), CGPoint(x: 0, y: cut),
      ])
      path.closeSubpath()
    }
    context.fill(shape, with: .color(.white))
    context.stroke(shape, with: .color(Color(.border)))
    // A hair wider than its cell, so no line shows between two.
    for box in ink {
      context.fill(
        Path(
          CGRect(
            x: box.x * side, y: box.y * side, width: box.width * side + 0.5,
            height: box.height * side + 0.5)), with: .color(.black))
    }
  }

  private func thumb(_ context: inout GraphicsContext, _ middle: Double, _ side: Double) {
    let width = side * Self.thumb
    let shape = Path(
      roundedRect: CGRect(
        x: middle - width / 2, y: side * 0.86, width: width, height: side * 0.3),
      cornerRadius: width / 2)
    context.fill(shape, with: .color(.mutedForeground))
    context.stroke(shape, with: .color(Color(.background)))
  }
}
