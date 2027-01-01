import CoreGraphics

extension PictureArea {
  public func pictureSize(filling box: CGSize) -> CGSize {
    CGSize(width: box.width / width, height: box.height / height)
  }

  public func place(of area: PictureArea, in box: CGSize) -> CGRect {
    let picture = pictureSize(filling: box)
    return CGRect(
      x: (area.x - x) * picture.width, y: (area.y - y) * picture.height,
      width: area.width * picture.width, height: area.height * picture.height)
  }

  /// Where a ring around another part goes: around a tiny icon it stays centered on it and never
  /// draws over it.
  public func ringPlace(around area: PictureArea, in box: CGSize) -> CGRect {
    let place = place(of: area, in: box)
    return place.insetBy(
      dx: min(0, (place.width - Self.smallestRing) / 2),
      dy: min(0, (place.height - Self.smallestRing) / 2))
  }

  private static let smallestRing = 36.0

  /// How much of a picture on a phone its play button takes at a corner, with the ring around what's
  /// under it.
  private static let corner = CGSize(width: 0.24, height: 0.34)

  /// A button in this part's bottom right corner would cover what someone has to press.
  public func isUnderCorner(_ ring: PictureArea) -> Bool {
    ring.x + ring.width > x + width * (1 - Self.corner.width)
      && ring.y + ring.height > y + height * (1 - Self.corner.height)
  }

  public func aspectRatio(of size: CGSize) -> Double {
    (width * size.width) / (height * size.height)
  }

  /// The most of this part that fills a box of another shape: its middle when it's too wide, and its
  /// top when it's too tall, since a screen says what it is at its top.
  public func cropped(to ratio: Double, of size: CGSize) -> PictureArea {
    let wider = aspectRatio(of: size) / ratio

    guard wider > 1 else {
      return PictureArea(x: x, y: y, width: width, height: height * wider)
    }

    let shown = width / wider
    return PictureArea(x: x + (width - shown) / 2, y: y, width: shown, height: height)
  }
}
