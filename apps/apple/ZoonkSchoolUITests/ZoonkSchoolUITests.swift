import Foundation
import Testing
import XCUIAutomation

/// A class's lesson from its first screen to its end, on the seeded school's own lesson and the
/// answers the API gave to it.
@Suite(.serialized)
@MainActor
struct ZoonkSchoolUITests {
  private let app = XCUIApplication()

  @Test func aStudentPlaysTheirClassLessonToItsEnd() throws {
    let bundle = Bundle(for: BundleToken.self)
    let stored = try #require(bundle.url(forResource: "stored-lesson", withExtension: "json"))
    app.launchEnvironment["ZOONK_STORED_LESSON"] = try String(contentsOf: stored, encoding: .utf8)
    app.launch()
    defer { app.terminate() }

    try #require(app.staticTexts["More jugs, same taste"].waitForExistence(timeout: 30))
    look("1-explanation")
    try press("Continue")

    // A number and its unit are joined by a no-break space.
    let option = app.buttons.matching(NSPredicate(format: "label == %@", "12\u{00A0}cups"))
      .firstMatch
    try #require(option.waitForExistence(timeout: 10))
    option.tap()
    try press("Check")
    try verdict("Correct!")
    look("2-question")
    try press("Continue")

    try placeDot(at: 9, of: 12)
    try press("Check")
    try verdict("Correct!")
    look("3-activity")
    try press("Continue")

    try write("10")
    try verdict("Correct!")
    try press("Continue")

    try write("Both have to grow by the same number of times.")
    try verdict("Your teacher will read this")
    look("4-written")
    try press("Continue")

    try verdict("A mix stays the same when every part grows by the same number of times.")
    try press("Continue")

    try #require(
      app.staticTexts["3 right answers"].waitForExistence(timeout: 20),
      "Expected the lesson's end with a mark for each answer")
    #expect(app.staticTexts["1 for your teacher"].exists)
    #expect(app.buttons["Done"].isEnabled)
    look("5-end")
  }

  private func press(_ label: String) throws {
    let button = app.buttons[label].firstMatch
    try #require(button.waitForExistence(timeout: 10), "Expected a “\(label)” button")
    button.tap()
  }

  /// Drags the number line's dot from 0, then again by what it's still off, since the line's end
  /// isn't known to the test.
  private func placeDot(at answer: Int, of end: Int) throws {
    let dot = app.descendants(matching: .any)["Your answer on the number line"].firstMatch
    try #require(dot.waitForExistence(timeout: 10))
    let step = (app.windows.firstMatch.frame.width - 2 * dot.frame.midX) / CGFloat(end)

    for _ in 0..<3 {
      let placed = Int((dot.value as? String ?? "").prefix { $0.isNumber }) ?? 0
      if placed == answer { return }
      let center = dot.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
      center.press(
        forDuration: 0.1,
        thenDragTo: center.withOffset(CGVector(dx: step * CGFloat(answer - placed), dy: 0)))
    }

    #expect((dot.value as? String ?? "").hasPrefix("\(answer)"))
  }

  private func write(_ words: String) throws {
    let field = app.descendants(matching: .any).matching(
      NSPredicate(
        format: "elementType == %d OR elementType == %d",
        XCUIElement.ElementType.textField.rawValue,
        XCUIElement.ElementType.textView.rawValue)
    ).firstMatch
    try #require(field.waitForExistence(timeout: 10))
    field.tap()
    field.typeText(words)
    try press("Check")
  }

  private func verdict(_ words: String) throws {
    let line = app.descendants(matching: .any).matching(
      NSPredicate(format: "label CONTAINS %@", words)
    ).firstMatch
    try #require(line.waitForExistence(timeout: 10), "Expected “\(words)”")
  }

  private func look(_ name: String) {
    Attachment.record(app.screenshot().pngRepresentation, named: "\(name).png")
  }
}

private final class BundleToken {}
