import SwiftUI

/// Where a base map's drawing sits in a view: its `crop`, in the drawing's own units, scaled to
/// points. `mapExplorer` and the thematic map figure both draw through it.
struct BaseMapFrame: Equatable {
  let crop: CGRect
  let scale: Double

  init(crop: CGRect, width: Double) {
    self.crop = crop
    scale = width / max(crop.width, 1)
  }

  var size: CGSize {
    CGSize(width: crop.width * scale, height: crop.height * scale)
  }

  var transform: CGAffineTransform {
    CGAffineTransform(scaleX: scale, y: scale).translatedBy(x: -crop.minX, y: -crop.minY)
  }

  func point(_ mapPoint: CGPoint) -> CGPoint {
    mapPoint.applying(transform)
  }
}

/// Paints a base map's regions into a `Canvas`, as main's `BaseMapView`. A region whose `fill`
/// is nil is left off.
struct BaseMapPainter {
  let map: BaseMapGeometry
  let transform: CGAffineTransform

  func path(_ data: String) -> Path {
    svg(data).applying(transform)
  }

  func paint(
    in context: GraphicsContext, sphere: Color? = nil, border: Color, borderWidth: Double,
    insets: Color? = nil, fill: (BaseMapGeometry.Region) -> Color?
  ) {
    if let sphere, let data = map.sphere {
      context.fill(path(data), with: .color(sphere))
    }

    for region in map.regions {
      guard let color = fill(region) else { continue }
      let shape = path(region.path)
      context.fill(shape, with: .color(color))
      context.stroke(
        shape, with: .color(border), style: StrokeStyle(lineWidth: borderWidth, lineJoin: .round))
    }

    if let insets {
      for inset in map.insets {
        context.stroke(
          Path(CGRect(x: inset.x, y: inset.y, width: inset.width, height: inset.height))
            .applying(transform),
          with: .color(insets), lineWidth: 1)
      }
    }
  }

  func outline(_ id: String, in context: GraphicsContext, color: Color, width: Double) {
    guard let region = map.regions.first(where: { $0.id == id }) else { return }
    context.stroke(
      path(region.path), with: .color(color),
      style: StrokeStyle(lineWidth: width, lineJoin: .round))
  }
}

/// Which region a tap on the drawing meant. The shape under the finger wins; a region too small to
/// hit (Hawaii, the Federal District) counts when its center is within reach.
enum BaseMapHit {
  static let smallRegion = 24.0
  static let reach = 22.0

  static func region(
    at point: CGPoint, in map: BaseMapGeometry, transform: CGAffineTransform, among ids: Set<String>
  ) -> String? {
    let regions = map.regions.filter { ids.contains($0.id) }
    let mapPoint = point.applying(transform.inverted())
    let scale = hypot(transform.a, transform.b)

    if let exact = regions.first(where: { svg($0.path).contains(mapPoint) }) {
      return exact.id
    }

    return
      regions
      .compactMap { region -> (id: String, distance: Double)? in
        let box = region.box
        guard max(box.width, box.height) * scale < smallRegion else { return nil }
        let center = CGPoint(x: box.x + box.width / 2, y: box.y + box.height / 2)
          .applying(transform)
        let distance = hypot(center.x - point.x, center.y - point.y)
        return distance <= reach ? (region.id, distance) : nil
      }
      .min { $0.distance < $1.distance }?.id
  }
}

/// Mirrors main's `map-viewport` crop.
enum BaseMapFit {
  private static let minAspect = 0.62
  static let maxAspect = 1.05
  private static let spreadPadding = 0.6
  private static let edgePadding = 0.06
  /// Around the regions a thematic map lists, as a share of their larger side.
  private static let regionPadding = 0.04
  /// A thematic map taller than this widens instead, so the figure never fills the screen.
  static let maxRegionAspect = 1.25

  /// Around places: their spread with room on every side, closer than `maxZoom` never.
  static func fit(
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
  static func fit(map: CGSize, maxZoom: Double, boxes: [CGRect]) -> CGRect {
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
  var size: CGSize { CGSize(width: width, height: height) }
}

extension BaseMapGeometry.Box {
  var rect: CGRect { CGRect(x: x, y: y, width: width, height: height) }
}
