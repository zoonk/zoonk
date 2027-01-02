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
