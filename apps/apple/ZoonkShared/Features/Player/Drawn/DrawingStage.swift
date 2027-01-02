import CoreText
import SwiftUI

/// What a lesson's drawing needs beside its shapes: its icons, loaded once for every screen, and its
/// words as outlines, laid out once so a frame only fills them.
@MainActor
@Observable
final class DrawingStage {
  struct Words {
    /// At `pointSize`, from its baseline's start.
    let path: Path
    let width: CGFloat
  }

  private struct WordsKey: Hashable {
    let text: String
    let face: DrawingShape.Face?
    let weight: Int
  }

  static let pointSize: CGFloat = 32

  let book: DrawingBook
  private(set) var icons: [String: Image] = [:]
  @ObservationIgnored private var words: [WordsKey: Words] = [:]

  init(_ book: DrawingBook) {
    self.book = book
  }

  func load(from images: ImageLoader?) async {
    await withTaskGroup(of: (String, UIImage?).self) { group in
      for name in book.drawnIcons where icons[name] == nil {
        guard let url = book.icons[name].flatMap({ URL(string: $0.url) }) else { continue }
        group.addTask { (name, await images?.image(for: url, token: nil)) }
      }

      for await (name, image) in group {
        if let image { icons[name] = Image(uiImage: image) }
      }
    }
  }

  func words(of shape: PaintedShape) -> Words {
    let key = WordsKey(text: shape.text, face: shape.traits.face, weight: shape.traits.weight)
    if let kept = words[key] { return kept }

    let text = NSMutableAttributedString(AttributedString(shape.text).signsApart())
    text.addAttribute(
      .font, value: Self.font(shape.traits.face, weight: shape.traits.weight),
      range: NSRange(location: 0, length: text.length))
    let line = CTLineCreateWithAttributedString(text)
    let path = CGMutablePath()

    for run in CTLineGetGlyphRuns(line) as? [CTRun] ?? [] {
      let count = CTRunGetGlyphCount(run)
      var glyphs = [CGGlyph](repeating: 0, count: count)
      var positions = [CGPoint](repeating: .zero, count: count)
      CTRunGetGlyphs(run, CFRange(), &glyphs)
      CTRunGetPositions(run, CFRange(), &positions)
      let attributes = CTRunGetAttributes(run) as NSDictionary
      guard let font = attributes[kCTFontAttributeName] else { continue }

      for (glyph, position) in zip(glyphs, positions) {
        // Glyphs are drawn up from the baseline, and a view's y goes down.
        var place = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: position.x, ty: -position.y)
        if let outline = CTFontCreatePathForGlyph(font as! CTFont, glyph, &place) {
          path.addPath(outline)
        }
      }
    }

    let laidOut = Words(
      path: Path(path), width: CTLineGetTypographicBounds(line, nil, nil, nil))
    words[key] = laidOut
    return laidOut
  }

  private static func font(_ face: DrawingShape.Face?, weight: Int) -> UIFont {
    let named: UIFont.Weight =
      switch weight {
      case ..<450: .regular
      case ..<550: .medium
      case ..<650: .semibold
      case ..<750: .bold
      default: .heavy
      }

    return switch face {
    case .mono:
      UIFont(
        descriptor: UIFontDescriptor(fontAttributes: [
          .family: "Geist Mono", .traits: [UIFontDescriptor.TraitKey.weight: named],
        ]), size: pointSize)
    case .serif: .withSigns("Georgia", size: pointSize, weight: named)
    case nil: .geist(pointSize, weight: named)
    }
  }
}

extension EnvironmentValues {
  /// What the lesson's drawn screens and its map are drawn from. Nil in every other lesson.
  @Entry var drawingStage: DrawingStage?
  /// The icons the lesson's screens name, its drawing's or its own.
  @Entry var lessonIcons: [String: LessonIcon?] = [:]
}
