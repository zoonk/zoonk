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
    try press("Away or late")
    try press("Tell the school")
    try find("The school knows")
    // The wrong day was told, which is easy: the form starts on the next one with class.
    try press("Undo")
    #expect(app.buttons["Undo"].firstMatch.waitForNonExistence(timeout: 10))

    try press("How Ava is doing")
    try find("Can compare two ratios. Next comes adding fractions with different bottoms.")
    app.swipeUp()
    try press("Report card")
    #expect(app.buttons["Share"].waitForExistence(timeout: 10))
  }

  @Test func aWordToATeacherOpensItsTalk() throws {
    // Before they ever wrote to each other: a talk there is opens instead.
    let written = try answers(of: "family").filter {
      $0["operation"] as? String == "listTalks" && $0["after"] != nil
    }
    try start(
      "family", with: written + [["operation": "listTalks", "body": ["data": [Any]()]]])
    defer { app.terminate() }
    try openAva()
    // Under the days she missed and her marks.
    try find("Days at school")
    app.swipeUp()
    try press("Grace Lin")
    let field = app.textViews["Your message"].firstMatch
    try #require(field.waitForExistence(timeout: 10))
    // The cursor is there already.
    field.typeText("Ava left her jacket in the classroom.")
    // On a busy machine the keyboard comes up after the words, and lifts the button away from a tap.
    _ = app.keyboards.firstMatch.waitForExistence(timeout: 10)
    waitUntilStill(app.buttons["Send"].firstMatch)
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

  @Test func anotherDaysPageIsNeverShownAsTodays() throws {
    // The phone lost its signal overnight, with the app left open.
    let lost: [String: Any] = ["operation": "listChildren", "after": "listChildren", "status": 0]
    try start("family", with: [lost], later: "2026-12-25T12:00:00Z")
    defer { app.terminate() }
    try openAva()
    try find("Away or late")
    XCUIDevice.shared.press(.home)
    _ = app.wait(for: .runningBackground, timeout: 10)
    app.activate()

    try find("This page didn’t load")
    #expect(!text("Away or late").exists)
    app.navigationBars.buttons.firstMatch.tap()
    try find("Today")
    try find("This page didn’t load")
    #expect(!text("Ava").exists)
  }

  @Test func aTeacherOpensThePaperAFamilySentBack() throws {
    let family = try answers(of: "family")
    let paper = try #require(family.first { $0["operation"] as? String == "printPapers" })
    var talk = try #require(
      family.last {
        $0["operation"] as? String == "seeThread"
          && String(describing: $0["body"] ?? "").contains("signed trip paper")
      })
    var body = try #require(talk["body"] as? [String: Any])
    var data = try #require(body["data"] as? [String: Any])
    var said = try #require(data["messages"] as? [[String: Any]])
    said[0]["isMine"] = true
    said[0]["answer"] = [
      "choice": NSNull(), "papers": ["paper-0.pdf"], "mayOpenPapers": true,
    ]
    data["messages"] = said
    data["other"] = [
      "id": "0b6f1c1e-6d0a-7a55-9a10-000000000001", "initials": "MM", "name": "Maya Moss",
    ]
    body["data"] = data
    talk["body"] = body

    var file = paper
    file["operation"] = "file"
    file["sent"] = nil
    let talks = family.filter {
      $0["operation"] as? String == "listTalks" && $0["after"] == nil
    }

    try start("teacher", with: [talk, file] + talks)
    defer { app.terminate() }
    try press("Messages")
    try #require(text("signed trip paper").waitForExistence(timeout: 10))
    app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "signed trip paper")).firstMatch
      .tap()
    let theirs = app.buttons["File 1"].firstMatch
    try #require(theirs.waitForExistence(timeout: 10))
    theirs.tap()

    // The system's own viewer covers the talk.
    for _ in 0..<30 where theirs.exists && theirs.isHittable { Thread.sleep(forTimeInterval: 0.5) }
    #expect(!theirs.exists || !theirs.isHittable)
    #expect(!text("couldn’t be opened").exists)
  }

  private func answers(of file: String) throws -> [[String: Any]] {
    try #require(try stored(file)["answers"] as? [[String: Any]])
  }

  private func stored(_ file: String) throws -> [String: Any] {
    let url = try #require(
      Bundle(for: FamilyToken.self).url(forResource: file, withExtension: "json"))
    return try #require(
      JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
  }

  /// Opens the app as somebody from this folder. `first` come before their answers.
  private func start(_ file: String, with first: [[String: Any]] = [], later: String? = nil) throws
  {
    var person = try stored(file)
    person["answers"] = first + (try answers(of: file))
    person["later"] = later
    app.launchEnvironment["ZOONK_STORED_PERSON"] = String(
      decoding: try JSONSerialization.data(withJSONObject: person), as: UTF8.self)
    app.launch()
  }

  /// Under what the school asks, which is about her too.
  private func openAva() throws {
    let child = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Ava")).firstMatch
    try #require(child.waitForExistence(timeout: 30))
    if !child.isHittable { app.swipeUp() }
    child.tap()
  }

  private func waitUntilStill(_ element: XCUIElement) {
    var last = CGRect.null
    for _ in 0..<20 where element.frame != last {
      last = element.frame
      Thread.sleep(forTimeInterval: 0.5)
    }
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
