import XCTest

@testable import ZoonkCore

final class RegionFieldsTests: XCTestCase {
  func testTheOfflinePickerHasExactlyTheRegionsCoreLetsTheLearnerSelect() throws {
    struct Map: Decodable {
      struct Region: Decodable {
        let id, name: String
        let assignable: Bool
      }
      let regions: [Region]
    }
    let url = repoRootURL().appendingPathComponent(
      "packages/core/src/library/activities/base-maps/generated/index.json")
    let index = try JSONDecoder().decode([String: Map].self, from: Data(contentsOf: url))
    for map in [
      "brazil-states", "brazil-regions", "usa-states", "world", "europe", "americas", "africa",
      "asia", "world-continents",
    ] {
      let drawing = try XCTUnwrap(index[map])
      let regions = drawing.regions.filter { $0.assignable || map == "world-continents" }
      XCTAssertEqual(
        RegionFields.names(map), Dictionary(uniqueKeysWithValues: regions.map { ($0.id, $0.name) }),
        map)
    }
  }

  func testAFullSelectionReplacesItsLastRegionAndAcceptsAnyRequestedSubset() throws {
    let data = Data(
      #"{"baseMapId":"brazil-states","target":{"count":2,"ids":["BR-SP","BR-MG","BR-RJ"]}}"#.utf8)
    let fields = try JSONDecoder().decode(RegionFields.self, from: data)
    XCTAssertFalse(fields.complete(.selection(["BR-SP", "BR-SP"])))
    XCTAssertFalse(fields.complete(.selection(["BR-SP", "BR"])))
    let attempt = ["BR-SP", "BR-DF"]
    XCTAssertTrue(fields.complete(.selection(attempt)))
    XCTAssertFalse(fields.matches(.selection(attempt)))
    let revised = fields.target.tapping("BR-RJ", picked: attempt)
    XCTAssertTrue(fields.matches(.selection(revised)))
    XCTAssertEqual(fields.target.tapping("BR-SP", picked: revised), ["BR-RJ"])
  }
}
