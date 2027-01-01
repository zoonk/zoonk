import XCTest

@testable import ZoonkCore

final class ProductPlaceTests: XCTestCase {
  func testKeysPressedTogetherAreOneCapEach() {
    for (label, keys) in [
      ("Ctrl+Enter", ["Ctrl", "Enter"]), ("Ctrl-C", ["Ctrl", "C"]), ("+", ["+"]),
      ("Cmd + Shift + P", ["Cmd", "Shift", "P"]), ("Ctrl++", ["Ctrl", "+"]), ("F-5", ["F-5"]),
    ] {
      XCTAssertEqual(ProductPlace(kind: .keys, label: label).keys, keys, label)
    }
  }

  func testAnAddressAFileAndAPageAreToldApart() {
    for (label, opens) in [
      ("https://example.com", ProductPlace.Opened.address), ("/settings", .address),
      ("localhost:3000", .address), ("app.example.com/login", .address), ("src/app.ts", .file),
      (".env", .file), ("Settings", .page), ("Node.js settings", .page), ("localhosts", .page),
    ] {
      XCTAssertEqual(ProductPlace(kind: .open, label: label).opens, opens, label)
    }
  }

  func testAWebAddressOpensAndWhatPeopleNeedElsewhereCopies() {
    let site = ProductPlace(kind: .open, label: "http://localhost:8000/docs")
    XCTAssertEqual(site.link, URL(string: "http://localhost:8000/docs"))

    for label in ["/about", "src/app.ts"] {
      let place = ProductPlace(kind: .open, label: label)
      XCTAssertNil(place.link, label)
      XCTAssertEqual(place.copied, label)
    }

    XCTAssertNil(ProductPlace(kind: .open, label: "Settings").copied)
    XCTAssertNil(ProductPlace(kind: .press, label: "https://example.com").link)
    XCTAssertEqual(
      ProductPlace(kind: .type, label: "Name", value: "My site").copied, "My site")
  }
}
