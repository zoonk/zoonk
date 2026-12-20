import CoreGraphics

public enum LineCrossingLabelLayout {
  public struct Segment: Equatable, Sendable {
    public let from: CGPoint
    public let to: CGPoint

    public init(from: CGPoint, to: CGPoint) {
      self.from = from
      self.to = to
    }
  }

  public struct Label {
    public let segment: Segment
    public let size: CGSize
    public var isUpper = true
    public var isOptional = false

    public init(segment: Segment, size: CGSize, isUpper: Bool = true, isOptional: Bool = false) {
      self.segment = segment
      self.size = size
      self.isUpper = isUpper
      self.isOptional = isOptional
    }
  }

  private static let clearance: CGFloat = 3
  private static let shifts: [CGPoint] = {
    var points: [CGPoint] = []
    for y in -30...30 {
      for x in -30...30 { points.append(CGPoint(x: x, y: y)) }
    }
    return points.sorted { hypot($0.x, $0.y) < hypot($1.x, $1.y) }
  }()

  public static func chart(
    shown: [Label], revealed: [Label], in area: CGRect, guides: [Segment], obstacles: [CGRect]
  ) -> [CGRect?] {
    let visibleLines = shown.map(\.segment)
    let before = place(shown, in: area, lines: visibleLines, obstacles: obstacles, guides: guides)
    let answerLines = revealed.map(\.segment)
    guard !answerLines.isEmpty else { return before }

    let lines = visibleLines + answerLines
    var placed = before.map { box in
      box.flatMap { name in
        answerLines.contains { touches(padded(name), $0) } ? nil : name
      }
    }

    for (index, label) in shown.enumerated() {
      guard let origin = before[index], placed[index] == nil else { continue }
      placed[index] = placeLabel(
        label, in: area, lines: lines, obstacles: obstacles, placed: placed.compactMap { $0 },
        origin: origin, guides: guides, requiredLines: answerLines)
    }

    return placed
      + place(
        revealed, in: area, lines: lines, obstacles: obstacles,
        guides: guides, requiredLines: answerLines, placed: placed.compactMap { $0 })
  }

  public static func place(
    _ labels: [Label], in area: CGRect, lines: [Segment], obstacles: [CGRect],
    guides: [Segment] = [], requiredLines: [Segment] = [], placed: [CGRect] = []
  ) -> [CGRect?] {
    var occupied = placed
    return labels.map { label in
      let box = placeLabel(
        label, in: area, lines: lines, obstacles: obstacles, placed: occupied, guides: guides,
        requiredLines: requiredLines)
      if let box { occupied.append(box) }
      return box
    }
  }

  private static func placeLabel(
    _ label: Label, in area: CGRect, lines: [Segment], obstacles: [CGRect],
    placed: [CGRect], origin: CGRect? = nil, guides: [Segment], requiredLines: [Segment]
  ) -> CGRect? {
    let end = label.segment.from.y <= label.segment.to.y ? label.segment.from : label.segment.to
    let start =
      origin
      ?? CGRect(
        x: end.x < area.midX ? end.x + 8 : end.x - 8 - label.size.width,
        y: label.isUpper ? end.y - 8 - label.size.height : end.y + 8, width: label.size.width,
        height: label.size.height)
    let step = label.size.height / 6
    guard step > 0 else { return nil }
    let width = max(0, area.width - label.size.width)
    let height = max(0, area.height - label.size.height)

    func boxes(spacing: CGFloat, edgesOnly: Bool = false) -> [CGRect] {
      var boxes: [CGRect] = []
      let lastRow = Int(ceil(height / spacing))
      let lastColumn = Int(ceil(width / spacing))
      for row in 0...lastRow {
        let sidesOnly = edgesOnly && row > 0 && row < lastRow
        for index in 0...(sidesOnly ? min(1, lastColumn) : lastColumn) {
          let column = sidesOnly ? index * lastColumn : index
          let box = CGRect(
            x: area.minX + min(width, CGFloat(column) * spacing),
            y: area.minY + min(height, CGFloat(row) * spacing),
            width: label.size.width, height: label.size.height)
          if area.contains(box) { boxes.append(box) }
        }
      }
      return boxes
    }

    func nearest(
      _ boxes: [CGRect], preferOwnLine: Bool = false, _ accepts: (CGRect) -> Bool
    ) -> CGRect? {
      var best: CGRect?
      var bestGap = CGFloat.infinity
      var distance = CGFloat.infinity
      for box in boxes {
        let dx = box.midX - start.midX
        let dy = box.midY - start.midY
        let cost = dx * dx + dy * dy
        if !preferOwnLine && cost >= distance { continue }
        guard accepts(box) else { continue }
        let gap = preferOwnLine ? gapSquared(box, label.segment) : 0
        if (gap, cost) < (bestGap, distance) {
          best = box
          bestGap = gap
          distance = cost
        }
      }
      return best
    }

    func clearsRequired(_ box: CGRect) -> Bool {
      box.minX >= area.minX + 8 && area.contains(box)
        && requiredLines.allSatisfy { !touches(padded(box), $0) }
    }

    var otherLines = lines
    if let own = otherLines.firstIndex(of: label.segment) {
      otherLines.remove(at: own)
    }
    func belongsToLine(_ box: CGRect) -> Bool {
      belongsWith(box, named: label.segment, comparedTo: otherLines)
    }

    func avoidsMarks(_ box: CGRect) -> Bool {
      let halo = padded(box)
      return obstacles.allSatisfy { circle in
        let dx = max(box.minX - circle.midX, 0, circle.midX - box.maxX)
        let dy = max(box.minY - circle.midY, 0, circle.midY - box.maxY)
        return hypot(dx, dy) >= circle.width / 2 + clearance
      } && placed.allSatisfy { !halo.intersects($0) }
    }

    let strokes = [label.segment] + lines + guides
    func clearsStrokes(_ box: CGRect) -> Bool {
      strokes.allSatisfy { !touches(padded(box), $0) }
    }

    func avoidsNames(_ box: CGRect) -> Bool {
      placed.allSatisfy { box.intersection($0).isEmpty }
    }

    func safe(_ box: CGRect) -> Bool {
      clearsRequired(box) && avoidsNames(box)
    }

    func nearerThanGuides(_ box: CGRect) -> Bool {
      let own = gapSquared(box, label.segment)
      return guides.allSatisfy { own < gapSquared(box, $0) }
    }

    func named(_ box: CGRect) -> Bool {
      safe(box) && belongsToLine(box)
    }

    func fits(_ box: CGRect) -> Bool {
      named(box) && belongsWith(box, named: label.segment, comparedTo: guides)
    }

    func associated(_ box: CGRect) -> Bool {
      avoidsMarks(box) && !touches(padded(box), label.segment) && fits(box)
    }

    var associatedBox: CGRect?
    for shift in shifts {
      let box = start.offsetBy(dx: shift.x * step, dy: shift.y * step)
      guard associated(box) else { continue }
      if origin == nil && hypot(shift.x, shift.y) > 12 { return associatedBox ?? box }
      if clearsStrokes(box) { return box }
      if associatedBox == nil { associatedBox = box }
    }
    if let close = associatedBox ?? nearest(boxes(spacing: label.size.height), associated) {
      return close
    }
    func offLine(_ box: CGRect) -> Bool {
      avoidsMarks(box) && !touches(box, label.segment)
    }

    // Every pass from here walks the plot point by point and needs a `safe` box, most a `named`
    // one, so those are found once: a name with no place left fails every pass, and the learner
    // waits for all of them when an answer is revealed.
    let safeBoxes = boxes(spacing: min(1, step)).filter(safe)
    let namedBoxes = safeBoxes.filter(belongsToLine)
    func edgeBoxes() -> [CGRect] { boxes(spacing: 0.25, edgesOnly: true) }

    let preferred =
      nearest(namedBoxes, { clearsStrokes($0) && avoidsMarks($0) && fits($0) })
      ?? nearest(namedBoxes, { offLine($0) && fits($0) })
      ?? nearest(namedBoxes, { avoidsMarks($0) && fits($0) })
    if label.isOptional && origin == nil {
      return preferred
        ?? nearest(edgeBoxes(), { avoidsMarks($0) && fits($0) })
        ?? nearest(namedBoxes, { offLine($0) && nearerThanGuides($0) })
        ?? nearest(namedBoxes, offLine)
    }

    if let owned = preferred
      ?? nearest(
        namedBoxes,
        { box in
          let halo = padded(box)
          return !touches(halo, label.segment)
            && fits(box)
        })
      ?? nearest(namedBoxes, fits)
      ?? nearest(edgeBoxes(), fits)
      ?? nearest(namedBoxes, nearerThanGuides)
      ?? nearest(namedBoxes, avoidsMarks)
      ?? nearest(namedBoxes, { _ in true })
    {
      return owned
    }

    func onNamedSide(_ box: CGRect) -> Bool {
      requiredLines.allSatisfy { isOnNamedSide(box, named: label.segment, of: $0) }
    }

    func fallback(_ accepts: (CGRect) -> Bool) -> CGRect? {
      nearest(
        safeBoxes, preferOwnLine: true,
        { accepts($0) && onNamedSide($0) && avoidsMarks($0) })
        ?? nearest(safeBoxes, preferOwnLine: true, { accepts($0) && onNamedSide($0) })
        ?? nearest(safeBoxes, accepts)
    }

    return fallback(nearerThanGuides) ?? fallback({ _ in true })
      ?? (requiredLines.isEmpty && belongsToLine(start) && avoidsNames(start) ? start : nil)
  }

  private static func padded(_ box: CGRect) -> CGRect {
    box.insetBy(dx: -clearance, dy: -clearance)
  }

  private static func closestPoint(_ point: CGPoint, on line: Segment) -> CGPoint {
    let dx = line.to.x - line.from.x
    let dy = line.to.y - line.from.y
    let length = dx * dx + dy * dy
    let along =
      length == 0
      ? 0
      : min(1, max(0, ((point.x - line.from.x) * dx + (point.y - line.from.y) * dy) / length))
    return CGPoint(x: line.from.x + along * dx, y: line.from.y + along * dy)
  }

  private static func side(_ point: CGPoint, of line: Segment) -> CGFloat {
    (line.to.x - line.from.x) * (point.y - line.from.y)
      - (line.to.y - line.from.y) * (point.x - line.from.x)
  }

  private static func isOnNamedSide(_ box: CGRect, named: Segment, of line: Segment) -> Bool {
    let center = CGPoint(x: box.midX, y: box.midY)
    return side(center, of: line) * side(closestPoint(center, on: named), of: line) >= 0
  }

  private static func crosses(_ connector: Segment, _ line: Segment) -> Bool {
    side(connector.from, of: line) * side(connector.to, of: line) < 0
      && side(line.from, of: connector) * side(line.to, of: connector) < 0
  }

  private static func belongsWith(_ box: CGRect, named: Segment, comparedTo lines: [Segment])
    -> Bool
  {
    guard !lines.isEmpty else { return true }
    let center = CGPoint(x: box.midX, y: box.midY)
    let connector = Segment(from: center, to: closestPoint(center, on: named))
    guard !lines.contains(where: { crosses(connector, $0) }) else { return false }
    let own = gapSquared(box, named)
    return lines.allSatisfy { own < gapSquared(box, $0) }
  }

  private static func gapSquared(_ box: CGRect, _ line: Segment) -> CGFloat {
    if touches(box, line) { return 0 }
    func cornerGap(_ x: CGFloat, _ y: CGFloat) -> CGFloat {
      let nearest = closestPoint(CGPoint(x: x, y: y), on: line)
      let dx = x - nearest.x
      let dy = y - nearest.y
      return dx * dx + dy * dy
    }

    func endGap(_ point: CGPoint) -> CGFloat {
      let x = max(box.minX - point.x, 0, point.x - box.maxX)
      let y = max(box.minY - point.y, 0, point.y - box.maxY)
      return x * x + y * y
    }

    return min(
      cornerGap(box.minX, box.minY), cornerGap(box.minX, box.maxY),
      cornerGap(box.maxX, box.minY), cornerGap(box.maxX, box.maxY),
      endGap(line.from), endGap(line.to))
  }

  public static func touches(_ box: CGRect, _ segment: Segment) -> Bool {
    let from = segment.from
    let to = segment.to
    let low = max(box.minY, min(from.y, to.y))
    let high = min(box.maxY, max(from.y, to.y))
    guard low <= high else { return false }
    if from.y == to.y {
      return max(from.x, to.x) >= box.minX && min(from.x, to.x) <= box.maxX
    }
    let dx = to.x - from.x
    let dy = to.y - from.y
    let first = from.x + (low - from.y) / dy * dx
    let last = from.x + (high - from.y) / dy * dx
    return max(first, last) >= box.minX && min(first, last) <= box.maxX
  }
}
