import Foundation
import Testing
import XCUIAutomation

/// A family answers its school on a seeded school's own answers: signed in, and by a message's link
/// with nobody signed in.
@Suite(.serialized)
@MainActor
struct FamilyUITests {
  private let app = XCUIApplication()

  @Test func aTapAnswersWhereItsRead() throws {
    try start("family")
    defer { app.terminate() }
    try find("Can Ava stay until 4:30 on Thursday to finish the science poster?")
    try press("Yes")
    #expect(app.buttons["Yes"].waitForNonExistence(timeout: 10))
  }

  @Test func aFamilySeesAChildAndSaysTheyWontBeAtSchool() throws {
    try start("family")
    defer { app.terminate() }
    try openAva()
    try press("Won’t be at school")
    try press("Tell the school")
    try find("The school knows")
    // The wrong day was told, which is easy: the form starts on today.
    try press("Undo")
    #expect(app.buttons["Undo"].firstMatch.waitForNonExistence(timeout: 10))

    try press("How Ava is doing")
    try find("Can compare two ratios. Next comes adding fractions with different bottoms.")
    app.swipeUp()
    try press("Report card")
    #expect(app.buttons["Share"].waitForExistence(timeout: 10))
  }

  @Test func aWordToATeacherOpensItsTalk() throws {
    try start("family")
    defer { app.terminate() }
    try openAva()
    try press("Grace Lin")
    let field = app.textViews["Your message"].firstMatch
    try #require(field.waitForExistence(timeout: 10))
    // The cursor is there already.
    field.typeText("Ava left her jacket in the classroom.")
    try press("Send")
    try find("The school keeps these messages.")
    try find("Ava left her jacket in the classroom.")
  }

  @Test func whatTheOfficeHasToAnswerCanBeTakenBack() throws {
    try start("family")
    defer { app.terminate() }
    try openAva()
    app.swipeUp()
    try press("Your family")
    app.swipeUp()
    try press("Add an allergy or a medicine")
    let field = app.textViews["What should everyone know?"].firstMatch
    try #require(field.waitForExistence(timeout: 10))
    field.typeText("Peanut allergy")
    try press("Tell the office")
    try find("Peanut allergy")
    #expect(app.buttons["Undo"].firstMatch.waitForExistence(timeout: 5))
  }

  @Test func aLinkOpensItsMessageAloneAndStopCanBeTakenBack() throws {
    try start("link")
    defer { app.terminate() }
    try find("Can Ava stay until 4:30 on Thursday to finish the science poster?")
    #expect(!app.tabBars.firstMatch.exists)
    try press("No")
    try find("Thanks. The school knows.")

    app.swipeUp()
    try press("Stop messages from this school here")
    try find("Stopped")
    try press("Undo")
    #expect(app.buttons["Stop messages from this school here"].waitForExistence(timeout: 10))

    try press("Your children")
    #expect(app.buttons["Send me a code"].waitForExistence(timeout: 10))
  }

  @Test func aLinkThatEndedAsksForACode() throws {
    try start("link-ended")
    defer { app.terminate() }
    #expect(app.buttons["Send me a code"].waitForExistence(timeout: 30))
  }

  private func start(_ file: String) throws {
    let url = try #require(
      Bundle(for: FamilyToken.self).url(forResource: file, withExtension: "json"))
    app.launchEnvironment["ZOONK_STORED_PERSON"] = try String(contentsOf: url, encoding: .utf8)
    app.launch()
  }

  /// Under what the school asks, which is about her too.
  private func openAva() throws {
    let child = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Ava")).firstMatch
    try #require(child.waitForExistence(timeout: 30))
    if !child.isHittable { app.swipeUp() }
    child.tap()
  }

  private func text(_ words: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words))
      .firstMatch
  }

  @discardableResult
  private func find(_ words: String) throws -> XCUIElement {
    let found = text(words)
    try #require(found.waitForExistence(timeout: 30), "Expected “\(words)”")
    return found
  }

  private func press(_ label: String) throws {
    let button = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", label))
      .firstMatch
    try #require(button.waitForExistence(timeout: 10), "Expected a “\(label)” button")
    button.tap()
  }
}

private final class FamilyToken {}
