import XCTest

@testable import Zoonk

final class LessonVisualDecodingTests: XCTestCase {
  func testStepsWrittenBeforePlotsStillDecode() throws {
    XCTAssertEqual(try visual(chart)?.title, "Sales")
    XCTAssertEqual(try visual(timeline)?.title, "Moon landing")

    guard case .check(let content) = try step(check(visual: nil)).content else {
      return XCTFail("Expected a check")
    }

    XCTAssertNil(content.visual, "a question written before charts shows none")
  }

  func testAVisualThisVersionCantDrawLeavesOutOnlyWhatNeedsIt() throws {
    let unknown = #"{"kind": "diagram", "title": "Somewhere", "nodes": []}"#

    XCTAssertEqual(try visual(unknown), .unknown)
    XCTAssertEqual(
      try step(check(visual: unknown)).kind, .unsupported, "its question can't be answered")

    let explanation = try step(
      #"""
      {"id": "1", "position": 0, "kind": "explanation",
       "content": {"title": null, "text": "Look around.", "visual": \#(unknown)}}
      """#)
    XCTAssertEqual(explanation.kind, .explanation, "an explanation goes on without it")

    let set = try JSONDecoder().decode(
      PracticeItemSet.self,
      from: Data(
        #"""
        {"count": 2, "id": "set", "kind": "chart", "listening": null, "position": 1,
         "source": null, "text": null, "title": "Read the chart", "visual": \#(unknown)}
        """#.utf8))
    XCTAssertEqual(set.visual, .unknown, "a question's set still opens")
  }

  /// Its classes' colors say whether they run low to high, so a guess would misread the map.
  func testAMapWhoseScaleIsNewIsntDrawn() throws {
    XCTAssertEqual(
      try visual(mapVisual.replacing(#""ranges""#, with: #""bands""#)), .unknown)
  }

  func testAMapAndAMapActivitysDrawingDecode() throws {
    guard case .map(let map) = try visual(mapVisual) else {
      return XCTFail("Expected a map")
    }

    XCTAssertEqual(map.baseMapId, "brazil-regions")
    XCTAssertEqual(map.classes.first?.regions.first?.value, 17.3)
    XCTAssertEqual(map.scale, .ranges)

    guard case .activity(let activity) = try step(mapExplorer).content else {
      return XCTFail("Expected an activity")
    }

    XCTAssertEqual(activity.baseMap?.baseMapId, "europe")
    XCTAssertEqual(activity.baseMap?.places.first?.x, 412.5)
  }

  private func visual(_ json: String) throws -> LessonVisual? {
    try JSONDecoder().decode(LessonVisual.self, from: Data(json.utf8))
  }

  private func step(_ json: String) throws -> LessonStep {
    try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
  }
}

private let chart = #"""
  {"kind": "chart", "chart": "line", "title": "Sales", "categoryLabel": "Month",
   "valueLabel": "Sales", "unit": null, "axisStart": 10, "categories": ["Jan", "Feb"],
   "series": [{"name": "Shop", "values": [12, 14]}], "source": null}
  """#

private let mapVisual = #"""
  {"kind": "map", "title": "População por região, 2022", "baseMapId": "brazil-regions",
   "scale": "ranges", "unit": "mi", "source": "IBGE, Censo 2022", "classes": [
     {"label": "Até 20 milhões", "upTo": 20, "regions": [
       {"id": "BR-N", "name": "Norte", "value": 17.3}]},
     {"label": "Mais de 20 milhões", "upTo": null, "regions": [
       {"id": "BR-SE", "name": "Sudeste", "value": 84.8}]}]}
  """#

private let mapExplorer = #"""
  {"id": "step", "position": 0, "skillId": null, "citation": null, "image": null,
   "imagePending": false, "kind": "activity", "minTolerance": null, "roundedAnswer": null,
   "baseMap": {"baseMapId": "europe", "places": [{"id": "paris", "x": 412.5, "y": 300}]},
   "content": {"template": "mapExplorer", "prompt": "Explore", "check": {"kind": "interaction", "explanation": "Look"},
     "fields": {"baseMapId": "europe", "places": []}}}
  """#

private let timeline = #"""
  {"kind": "timeline", "title": "Moon landing",
   "events": [{"date": "1969", "label": "Apollo 11", "detail": null}]}
  """#

private func check(visual: String?) -> String {
  let visual = visual.map { #", "visual": \#($0)"# } ?? ""

  return #"""
    {"id": "check", "position": 0, "skillId": null, "citation": null, "image": null,
     "imagePending": false, "kind": "check", "content": {
       "question": "What now?", "context": null, "basis": null, "options": [
         {"id": "go", "isCorrect": true, "reason": "Ready.", "text": "Ask"}]\#(visual)}}
    """#
}
