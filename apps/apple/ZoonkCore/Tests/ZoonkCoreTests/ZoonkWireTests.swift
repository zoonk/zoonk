import Foundation
import Testing
import ZoonkWire

@Suite("ZoonkWire")
struct ZoonkWireTests {
  @Test func loadsBundledCodeLanguageCatalog() {
    #expect(!CodeLanguageCatalog.bundled.languages.isEmpty)
  }

  @Test func unknownAPIEnumSentinelThrowsUnsupportedAPIEnum() {
    #expect(throws: UnsupportedAPIEnum.self) {
      _ = try JSONDecoder().decode(
        ChallengeContent.Choice.Quality.self, from: Data(#""__unknown_api_value__""#.utf8))
    }
  }
}
