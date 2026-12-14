import CoreGraphics
import Foundation

/// Mirrors main's `map-viewport` crop.
public enum BaseMapFit {
  private static let minAspect = 0.62
  public static let maxAspect = 1.05
  private static let spreadPadding = 0.6
  private static let edgePadding = 0.06
  /// Around the regions a thematic map lists, as a share of their larger side.
  private static let regionPadding = 0.04
  /// A thematic map taller than this widens instead, so the figure never fills the screen.
  public static let maxRegionAspect = 1.25

  /// Around places: their spread with room on every side, closer than `maxZoom` never.
  public static func fit(
    map: CGSize, maxAspect wantedMaxAspect: Double = maxAspect, maxZoom: Double,
    points: [CGPoint], minAspect wantedMinAspect: Double? = nil
  ) -> CGRect {
    guard let left = points.map(\.x).min(), let right = points.map(\.x).max(),
      let top = points.map(\.y).min(), let bottom = points.map(\.y).max()
    else {
      return CGRect(origin: .zero, size: map)
    }

    let edge = max(map.width, map.height) * edgePadding
    let wanted = withAspect(
      CGSize(
        width: max((right - left) * (1 + spreadPadding) + edge * 2, map.width / maxZoom),
        height: max((bottom - top) * (1 + spreadPadding) + edge * 2, map.height / maxZoom)),
      maxAspect: min(wantedMaxAspect, maxAspect), minAspect: wantedMinAspect ?? minAspect)

    return placed(wanted, around: CGPoint(x: (left + right) / 2, y: (top + bottom) / 2), in: map)
  }

  /// Around regions' boxes: their extent with a little room, closer than `maxZoom` never.
  public static func fit(map: CGSize, maxZoom: Double, boxes: [CGRect]) -> CGRect {
    guard let first = boxes.first else {
      return CGRect(origin: .zero, size: map)
    }

    let extent = boxes.dropFirst().reduce(first) { $0.union($1) }
    let padding = max(extent.width, extent.height) * regionPadding
    var size = CGSize(
      width: max(extent.width + padding * 2, map.width / maxZoom),
      height: max(extent.height + padding * 2, map.height / maxZoom))

    if size.height / size.width > maxRegionAspect {
      size.width = size.height / maxRegionAspect
    }

    return placed(size, around: CGPoint(x: extent.midX, y: extent.midY), in: map)
  }

  private static func placed(_ wanted: CGSize, around center: CGPoint, in map: CGSize) -> CGRect {
    let size = CGSize(width: min(wanted.width, map.width), height: min(wanted.height, map.height))

    return CGRect(
      x: clamp(center.x - size.width / 2, 0, map.width - size.width),
      y: clamp(center.y - size.height / 2, 0, map.height - size.height),
      width: size.width, height: size.height)
  }

  private static func withAspect(
    _ box: CGSize, maxAspect: Double, minAspect wantedMinAspect: Double
  ) -> CGSize {
    let aspect = box.height / box.width
    let floor = min(wantedMinAspect, maxAspect)

    if aspect > maxAspect {
      return CGSize(width: box.height / maxAspect, height: box.height)
    }

    return aspect < floor ? CGSize(width: box.width, height: box.width * floor) : box
  }

  private static func clamp(_ value: Double, _ low: Double, _ high: Double) -> Double {
    min(max(value, low), high)
  }
}

extension BaseMapGeometry {
  public var size: CGSize { CGSize(width: width, height: height) }
}

extension BaseMapGeometry.Box {
  public var rect: CGRect { CGRect(x: x, y: y, width: width, height: height) }
}
