import CoreGraphics
import XCTest

@testable import ZoonkCore

final class MapViewportTests: XCTestCase {
  func testTranslatedCourseMatchesSourceOrTranslatedName() {
    for references in ["Onde fica a América do Norte?", "Onde fica North America?"] {
      XCTAssertTrue(
        MapViewport.isNamed(
          references: references, source: "North America", text: "América do Norte"))
    }
    XCTAssertFalse(
      MapViewport.isNamed(
        references: "Onde fica a Europa?", source: "North America", text: "América do Norte"))
  }
  func testNamedStreetStaysBesideItsOwnPathAtNormalAndTwiceTheTextSize() throws {
    for width in [100.0, 200.0] {
      let broad = MapViewport.Label(
        center: CGPoint(x: 160, y: 120),
        size: CGSize(width: width, height: width * 0.12), angle: 0, street: true,
        priority: true, positions: [CGPoint(x: 20, y: 120), CGPoint(x: 300, y: 120)])
      let oxford = MapViewport.Label(
        center: CGPoint(x: 160, y: 83), size: broad.size,
        angle: 0, street: true, priority: false,
        positions: [CGPoint(x: 20, y: 83), CGPoint(x: 300, y: 83)])
      let spot = try XCTUnwrap(
        MapViewport.placeLabels(
          [broad, oxford],
          pins: [CGPoint(x: 160, y: 120)], frame: CGSize(width: 320, height: 240))[0])
      XCTAssertLessThanOrEqual(abs(spot.y - 120), 40)
      XCTAssertLessThan(abs(spot.y - 120), abs(spot.y - 83))
      XCTAssertTrue(
        abs(spot.x - 160) >= width * spot.scale / 2 + 20
          || abs(spot.y - 120) >= broad.size.height * spot.scale / 2 + 20)
    }
  }
  func testQuestionNamesOutrankAnswerOnlyNamesAtMinimumSize() throws {
    let choice = MapViewport.Label(
      center: CGPoint(x: 50, y: 10), size: CGSize(width: 110, height: 12), angle: 0, street: false,
      priority: true)
    var question = choice
    question.question = true
    let spots = MapViewport.placeLabels(
      [choice, question], pins: [], frame: CGSize(width: 100, height: 20))
    XCTAssertNil(spots[0])
    let kept = try XCTUnwrap(spots[1])
    XCTAssertGreaterThanOrEqual(kept.scale, 0.8)
  }

  private let map = CGSize(width: 1000, height: 800)

  func testCloseUpIsCenteredOnThePlacesAndStaysInsideTheMap() {
    let crop = BaseMapFit.fit(
      map: map, maxZoom: 4, points: [CGPoint(x: 900, y: 700), CGPoint(x: 980, y: 780)])

    XCTAssertGreaterThanOrEqual(crop.width, map.width / 4, "no closer than the map's zoom allows")
    XCTAssertLessThanOrEqual(crop.maxX, map.width)
    XCTAssertLessThanOrEqual(crop.maxY, map.height)
    XCTAssertTrue(crop.contains(CGPoint(x: 980, y: 780)))
  }

  func testPinsOnTheSameSpotArePushedApartToTheirSpacing() {
    let spread = MapViewport.spread(
      [CGPoint(x: 100, y: 100), CGPoint(x: 100, y: 100)], distance: 40,
      in: CGSize(width: 300, height: 300))
    let gap = hypot(spread[0].x - spread[1].x, spread[0].y - spread[1].y)

    XCTAssertGreaterThanOrEqual(gap, 39.9)
  }

  func testPinsStayInsideTheFrame() {
    let spread = MapViewport.spread(
      [CGPoint(x: 0, y: 0), CGPoint(x: 299, y: 299)], distance: 40,
      in: CGSize(width: 300, height: 300))

    for pin in spread {
      XCTAssertTrue((20...280).contains(pin.x) && (20...280).contains(pin.y), "\(pin)")
    }
  }
}
