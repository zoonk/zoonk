import CoreGraphics
import XCTest

@testable import Zoonk

final class ThematicMapTests: XCTestCase {
  func testATapOnARegionPicksItAndATinyRegionCountsWithinReach() throws {
    let map = try geometry()
    let frame = CGAffineTransform.identity
    let listed: Set<String> = ["BIG", "TINY"]

    XCTAssertEqual(
      BaseMapHit.region(at: CGPoint(x: 50, y: 50), in: map, transform: frame, among: listed), "BIG")
    XCTAssertEqual(
      BaseMapHit.region(at: CGPoint(x: 165, y: 151), in: map, transform: frame, among: listed),
      "TINY", "the nearest small region whose center is within 22 points")
    XCTAssertNil(
      BaseMapHit.region(at: CGPoint(x: 180, y: 151), in: map, transform: frame, among: listed),
      "never a region whose center is out of reach")
    XCTAssertNil(
      BaseMapHit.region(at: CGPoint(x: 110, y: 50), in: map, transform: frame, among: listed),
      "a region too big to miss counts only under the finger")
    XCTAssertNil(
      BaseMapHit.region(at: CGPoint(x: 50, y: 50), in: map, transform: frame, among: ["TINY"]),
      "a region the map doesn't list is ground")
  }

  func testATinyRegionDrawnLargeCountsOnlyUnderTheFinger() throws {
    let map = try geometry()
    let zoomed = CGAffineTransform(scaleX: 20, y: 20)

    XCTAssertNil(
      BaseMapHit.region(
        at: CGPoint(x: 151 * 20 + 25, y: 151 * 20), in: map, transform: zoomed,
        among: ["TINY"]))
    XCTAssertEqual(
      BaseMapHit.region(
        at: CGPoint(x: 151 * 20, y: 151 * 20), in: map, transform: zoomed, among: ["TINY"]),
      "TINY")
  }

  func testRangesStepThroughTheRampEvenly() {
    XCTAssertEqual(LessonMapModel.steps(count: 2), [2, 4])
    XCTAssertEqual(LessonMapModel.steps(count: 3), [1, 3, 5])
    XCTAssertEqual(LessonMapModel.steps(count: 4), [1, 2, 4, 5])
    XCTAssertEqual(LessonMapModel.steps(count: 5), [1, 2, 3, 4, 5])
  }

  func testTheCropHoldsTheListedRegionsNoCloserThanTheDrawingAllows() throws {
    let map = try geometry()
    let crop = LessonMapModel(map: visual(ids: ["TINY"])).crop(in: map)

    XCTAssertTrue(crop.contains(CGRect(x: 150, y: 150, width: 2, height: 2)))
    XCTAssertEqual(crop.width, map.width / map.maxZoom, accuracy: 0.01)
    XCTAssertGreaterThanOrEqual(crop.minX, 0)
    XCTAssertLessThanOrEqual(crop.maxY, map.height)
  }

  func testOnlyATallCropSetsTheLegendBesideTheMap() {
    let model = LessonMapModel(map: visual(ids: ["BIG"]))

    XCTAssertTrue(model.isTall(CGRect(x: 0, y: 0, width: 1000, height: 1015)), "Brazil")
    XCTAssertFalse(model.isTall(CGRect(x: 0, y: 0, width: 1000, height: 585)), "the United States")
  }

  func testAMapWithoutValuesReadsItsClassAndOneWithValuesItsValue() {
    let ranks = LessonMapModel(map: DebugLessonMaps.humanDevelopment)
    let chile = ranks.region("CL")

    XCTAssertEqual(chile.map(ranks.reading), "Muito alto")
    XCTAssertEqual(ranks.entries.map(\.label), ["Médio", "Alto", "Muito alto"], "lowest first")

    let literacy = LessonMapModel(map: DebugLessonMaps.literacy)
    XCTAssertEqual(
      literacy.entries.last?.regions.map(\.name), ["Alagoas", "Maranhão", "Paraíba", "Piauí"],
      "a class lists its regions alphabetically")
  }

  func testAResponseNamesEveryMapItsVisualsAndActivitiesDraw() {
    let json = Data(
      #"""
      {"steps": [{"content": {"visual": {"kind": "map", "baseMapId": "brazil-states"}}},
       {"baseMap": {"baseMapId":"usa-states", "places": []}}, {"text": "baseMapId is a word"}]}
      """#.utf8)

    XCTAssertEqual(BaseMapRequests.named(in: json), ["brazil-states", "usa-states"])
    XCTAssertEqual(BaseMapRequests.named(in: Data(#"{"steps": []}"#.utf8)), [])
  }

  private func geometry() throws -> BaseMapGeometry {
    try JSONDecoder().decode(
      BaseMapGeometry.self,
      from: Data(
        #"""
        {"width": 400, "height": 400, "maxZoom": 4, "insets": [], "labels": [], "legend": [],
         "sphere": null, "streets": [], "regions": [
          {"id": "BIG", "name": "Big", "tone": "focus", "path": "M0 0H100V100H0Z",
           "box": {"x": 0, "y": 0, "width": 100, "height": 100}},
          {"id": "TINY", "name": "Tiny", "tone": "focus", "path": "M150 150H152V152H150Z",
           "box": {"x": 150, "y": 150, "width": 2, "height": 2}}]}
        """#.utf8))
  }

  private func visual(ids: [String]) -> LessonMapVisual {
    LessonMapVisual(
      title: "Test", baseMapId: "test", scale: .categories, unit: nil,
      classes: [
        .init(
          label: "One", upTo: nil, regions: ids.map { .init(id: $0, name: $0, value: nil) })
      ], source: nil)
  }
}
