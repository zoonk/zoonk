import CoreGraphics
import XCTest

@testable import ZoonkCore

@MainActor
final class LineCrossingPlacementParityTests: XCTestCase {
  func testMovingAFlatLineSidewaysDoesNotLabelItTwice() {
    typealias Layout = LineCrossingLabelLayout
    let cross = CGPoint(x: 234.15548, y: 115.4717)
    let flat = Layout.Segment(from: CGPoint(x: 0, y: cross.y), to: CGPoint(x: 300, y: cross.y))
    let falling = Layout.Segment(from: CGPoint(x: 0, y: 40), to: CGPoint(x: 300, y: 136.69434))
    let boxes = Layout.chart(
      shown: [
        .init(segment: flat, size: CGSize(width: 45, height: 22)),
        .init(segment: falling, size: CGSize(width: 74, height: 22)),
        .init(segment: flat, size: CGSize(width: 55, height: 22), isUpper: false, isOptional: true),
      ], revealed: [], in: CGRect(x: 0, y: 0, width: 300, height: 200),
      guides: [
        .init(from: flat.from, to: cross),
        .init(from: CGPoint(x: cross.x, y: 200), to: cross),
      ],
      obstacles: [
        CGRect(x: 268.75, y: cross.y - 15.25, width: 30.5, height: 30.5),
        CGRect(x: 179.75, y: 87.60132, width: 30.5, height: 30.5),
        CGRect(x: cross.x - 7, y: cross.y - 7, width: 14, height: 14),
      ])
    XCTAssertEqual(boxes.map { $0?.origin }, [CGPoint(x: 235, y: 75), CGPoint(x: 8, y: 10), nil])
  }

  func testChartNamesAreNearestTheirOwnNamedLineAtNarrowPlotSizes() {
    var failures: [String] = []
    for (width, height) in [(176.0, 156.0), (204, 156), (204, 204), (204, 240)] {
      let cost = LineCrossingLabelLayout.Segment(
        from: CGPoint(x: 0, y: height * (1 - 2500.0 / 5625)),
        to: CGPoint(x: width, y: height * (1 - 4375.0 / 5625)))
      let revenue = LineCrossingLabelLayout.Segment(
        from: CGPoint(x: 0, y: height), to: CGPoint(x: width, y: 0))
      let before = LineCrossingLabelLayout.Segment(
        from: CGPoint(x: 0, y: height * (1 - 2000.0 / 5625)),
        to: CGPoint(x: width, y: height * (1 - 3875.0 / 5625)))
      let cross = CGPoint(x: width * 250 / 375, y: height * (1 - 3750.0 / 5625))
      let guides = [
        LineCrossingLabelLayout.Segment(from: CGPoint(x: 0, y: cross.y), to: cross),
        LineCrossingLabelLayout.Segment(from: CGPoint(x: cross.x, y: height), to: cross),
      ]
      let own = [cost, revenue]
      let labels = zip(own, [45.0, 74]).map {
        LineCrossingLabelLayout.Label(segment: $0, size: CGSize(width: $1, height: 22))
      }
      let shown =
        labels + [
          .init(
            segment: before, size: CGSize(width: 55, height: 22), isUpper: false, isOptional: true
          )
        ]
      let boxes = LineCrossingLabelLayout.chart(
        shown: shown, revealed: [], in: CGRect(x: 0, y: 0, width: width, height: height),
        guides: guides, obstacles: [])
      for (index, box) in boxes.enumerated() {
        if index < own.count { XCTAssertNotNil(box, "\(width) × \(height), name \(index)") }
        guard let box else { continue }
        let ownLine = shown[index].segment
        let nearestOwn = distance(box, to: ownLine)
        for other in (own + [before]) where other != ownLine {
          let otherDistance = distance(box, to: other)
          if nearestOwn > otherDistance + 0.1 {
            failures.append(
              "\(width)×\(height), name\(index): own \(nearestOwn), other \(otherDistance), box \(box)"
            )
          }
        }
      }
    }
    XCTAssertTrue(failures.isEmpty, failures.first ?? "")
  }

  func testAnswerKeepsClearAndUncrossedNamesStayPut() {
    for (width, height, offset, labelHeight) in [
      (176.0, 156.0, -20.0, 34.0), (176, 156, 20, 22), (176, 156, 40, 22), (176, 240, -40, 34),
      (320, 240, 40, 22),
    ] {
      let area = CGRect(x: 0, y: 0, width: width, height: height)
      let cost = LineCrossingLabelLayout.Segment(
        from: CGPoint(x: 0, y: height * 0.6 + offset),
        to: CGPoint(x: width, y: height * 0.3 + offset))
      let revenue = LineCrossingLabelLayout.Segment(
        from: CGPoint(x: 0, y: height), to: CGPoint(x: width, y: 0))
      let before = LineCrossingLabelLayout.Segment(
        from: CGPoint(x: 0, y: height * 0.6), to: CGPoint(x: width, y: height * 0.3))
      let shown = [cost, revenue, before].enumerated().map { index, segment in
        LineCrossingLabelLayout.Label(
          segment: segment, size: CGSize(width: 45, height: labelHeight),
          isUpper: index < 2, isOptional: index == 2)
      }
      let answer = LineCrossingLabelLayout.Label(
        segment: .init(
          from: CGPoint(x: 0, y: height * 0.6 - offset),
          to: CGPoint(x: width, y: height * 0.3 - offset)),
        size: CGSize(width: 90, height: labelHeight), isUpper: false)
      let beforeCheck = LineCrossingLabelLayout.chart(
        shown: shown, revealed: [], in: area, guides: [], obstacles: [])
      let afterCheck = LineCrossingLabelLayout.chart(
        shown: shown, revealed: [answer], in: area, guides: [], obstacles: [])
      XCTAssertEqual(beforeCheck.count, shown.count)
      XCTAssertEqual(afterCheck.count, shown.count + 1)
      XCTAssertNotNil(afterCheck.last ?? nil)
      for box in afterCheck.compactMap({ $0 }) {
        XCTAssertFalse(LineCrossingLabelLayout.touches(box, answer.segment))
      }
      for (index, pair) in zip(beforeCheck, afterCheck).enumerated() {
        let (before, after) = pair
        guard let before else {
          XCTAssertEqual(index, 2, "Only the optional before-line label may be hidden")
          XCTAssertNil(after)
          continue
        }
        let answerClears = !LineCrossingLabelLayout.touches(
          before.insetBy(dx: -3, dy: -3), answer.segment)
        if answerClears {
          XCTAssertEqual(
            before, after, "\(width) × \(height), \(offset), \(labelHeight), \(index)")
        } else {
          XCTAssertNotNil(after)
        }
      }
    }
  }

  private func distance(_ box: CGRect, to line: LineCrossingLabelLayout.Segment) -> Double {
    (0...2000).map { sample in
      let t = Double(sample) / 2000
      let x = line.from.x + (line.to.x - line.from.x) * t
      let y = line.from.y + (line.to.y - line.from.y) * t
      return hypot(max(box.minX - x, 0, x - box.maxX), max(box.minY - y, 0, y - box.maxY))
    }.min()!
  }
}
