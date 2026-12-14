import XCTest

@testable import ZoonkCore

final class CountryChoiceTests: XCTestCase {
  func testACoreSuggestionKeepsWhereTheLearnerLives() throws {
    let choices = try JSONDecoder().decode(
      [CountryChoice].self,
      from: Data(
        #"""
        [{"code":"PT","name":"Portugal","tag":"home"},
         {"code":"BR","name":"Brasil","tag":null}]
        """#.utf8))

    XCTAssertEqual(
      choices,
      [
        CountryChoice(code: "PT", name: "Portugal", isHome: true),
        CountryChoice(code: "BR", name: "Brasil"),
      ])
  }
}
