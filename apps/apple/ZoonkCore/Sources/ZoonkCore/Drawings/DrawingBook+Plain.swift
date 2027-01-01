import CoreGraphics

extension DrawingBook {
  /// The drawing where it's only looked at. A handle isn't drawn, nor is the card around a value
  /// that's set later on, which stays as plain words, so nobody takes either for something that
  /// answers.
  public func plain(_ shapes: [PaintedShape]) -> [PaintedShape] {
    let parts = Dictionary(grouping: shapes.filter { touchable.contains(String($0.owner)) }) {
      String($0.owner)
    }
    let handles = Set(parts.filter { Self.isHandle($0.value) }.keys)

    return shapes.filter { shape in
      let owner = String(shape.owner)
      return !handles.contains(owner) && !(touchable.contains(owner) && shape.isCard)
    }
  }

  /// With nothing of its own to show: a white disc with, at most, arrows on it.
  private static func isHandle(_ parts: [PaintedShape]) -> Bool {
    parts.contains { $0.traits.kind == .box && $0.fill?.isPage == true }
      && parts.allSatisfy { $0.traits.kind == .path || ($0.traits.kind == .box && $0.isDisc) }
  }
}

/// A taller box is a place on the drawing, where things go, and not a card around a value.
private let tallestCard: CGFloat = 70

extension PaintedShape {
  fileprivate var isDisc: Bool {
    abs(frame.width - frame.height) < 2 && Set(corners).count == 1
      && corners[0] >= frame.width / 2 - 1
  }

  fileprivate var isCard: Bool {
    traits.kind == .box && traits.dash.isEmpty && frame.height <= tallestCard
      && fill?.isPage == true
  }
}

extension DrawnPaint {
  /// The page's own color, which a card on the drawing is filled with.
  fileprivate var isPage: Bool {
    day.opacity == 1 && [day.red, day.green, day.blue].allSatisfy { $0 >= 250.0 / 255 }
  }
}
