import CoreGraphics

extension DrawingBook {
  /// The drawing where it's only looked at. A handle isn't drawn, and the card around a value that's
  /// set later on loses its line and stays as plain words, so nobody takes either for something that
  /// answers.
  public func plain(_ shapes: [PaintedShape]) -> [PaintedShape] {
    let parts = Dictionary(grouping: shapes.filter { touchable.contains(String($0.owner)) }) {
      String($0.owner)
    }
    let handles = Set(parts.filter { Self.isHandle($0.value) }.keys)

    return shapes.compactMap { shape in
      let owner = String(shape.owner)
      if handles.contains(owner) { return nil }
      return touchable.contains(owner) && shape.isCard ? shape.withoutLine() : shape
    }
  }

  /// With nothing of its own to show: a white disc with, at most, arrows on it.
  private static func isHandle(_ parts: [PaintedShape]) -> Bool {
    parts.contains { $0.traits.kind == .box && $0.fill?.isPage == true }
      && parts.allSatisfy { $0.traits.kind == .path || ($0.traits.kind == .box && $0.isDisc) }
  }
}

extension PaintedShape {
  fileprivate var isDisc: Bool {
    abs(frame.width - frame.height) < 2 && Set(corners).count == 1
      && corners[0] >= frame.width / 2 - 1
  }

  fileprivate var isCard: Bool {
    traits.kind == .box && traits.dash.isEmpty && fill?.isPage == true
  }
}

extension DrawnPaint {
  /// The page's own color, which a card on the drawing is filled with.
  fileprivate var isPage: Bool {
    day.opacity == 1 && [day.red, day.green, day.blue].allSatisfy { $0 >= 250.0 / 255 }
  }
}
