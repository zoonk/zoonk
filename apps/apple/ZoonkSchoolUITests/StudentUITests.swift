import Foundation
import Testing
import XCUIAutomation

/// A student's own work on a seeded school's own answers.
@Suite(.serialized)
@MainActor
struct StudentUITests {
  private let app = XCUIApplication()

  /// The line drops after the first answer, and then the app is closed.
  @Test func aTestGoesOnWithNoSignalAndAfterTheAppWasClosed() throws {
    app.launchEnvironment["ZOONK_KEEPS_PEOPLE"] = "new"
    try start(first: Self.noLine(for: ["answerTest", "beatTest", "handInTest"]))
    app.launchEnvironment["ZOONK_KEEPS_PEOPLE"] = "1"
    try press("Start")
    try find("30 min")
    try press("Start")
    let questions = try questions()
    try press(questions[0].firstChoice)
    try press("Next")
    try find(questions[1].words)
    try press(questions[1].firstChoice)
    try find("No connection. Your answers are safe here until it’s back.")
    app.terminate()

    try start(
      first: Self.noLine(for: [
        "answerTest", "beatTest", "handInTest", "openMyDay", "seeTestToTake", "startTest", "whoAmI",
      ]))
    try press("Start", within: 30)
    try find(questions[2].words)
    app.terminate()

    // Nobody stays on the device for the next test.
    try start(first: [["operation": "whoAmI", "status": 401, "body": [String: Any]()]])
    defer { app.terminate() }
    #expect(app.textFields["Email"].waitForExistence(timeout: 30))
  }

  @Test func whatsHandedInCanBeChanged() throws {
    try start(first: [])
    defer { app.terminate() }
    try press("4 more", within: 30)
    try press("Your street to scale")
    try press("Write")
    let field = app.textViews["Your answer"].firstMatch
    try #require(field.waitForExistence(timeout: 10))
    field.tap()
    field.type("One centimeter is ten meters.")
    try press("Hand it in")
    try find("Your teacher has it")
    try press("Change it")
    #expect(app.buttons["Hand it in"].waitForExistence(timeout: 10))
  }

  /// Each try has work of its own, so the first stays as their teacher reads it.
  @Test func aPracticeWithAMistakeIsTriedAgainFromTheStart() throws {
    let theirs = try #require(try study()["answers"] as? [[String: Any]])
    let said = { (operation: String) in theirs.first { $0["operation"] as? String == operation } }
    var practice = try #require(said("seePractice"))
    var body = try #require(practice["body"] as? [String: Any])
    var data = try #require(body["data"] as? [String: Any])
    data["questions"] = Array(try #require(data["questions"] as? [Any]).prefix(1))
    body["data"] = data
    practice["body"] = body

    var answer = try #require(said("answerPractice"))
    let first = "00000000-0000-4000-8000-000000000001"
    let second = "00000000-0000-4000-8000-000000000002"
    let started = { (id: String) in
      ["operation": "startPractice", "body": ["data": ["workId": id]]] as [String: Any]
    }
    let finished = { (id: String, wrong: Int) in
      [
        "operation": "finishPractice", "sent": ["workId": id],
        "body": ["data": ["finished": ["right": 1 - wrong, "waiting": 0, "wrong": wrong]]],
      ] as [String: Any]
    }
    answer["sent"] = ["workId": first]
    var again = answer
    again["sent"] = ["workId": second]

    try start(first: [
      practice, started(second).merging(["after": "finishPractice"]) { $1 }, started(first), answer,
      again, finished(first, 1), finished(second, 0),
    ])
    defer { app.terminate() }
    try press("4 more", within: 30)
    try press("Find equal ratios")

    for _ in 1...2 {
      try press("3 lemons in 2 cups")
      try press("Check")
      try press("Continue")
      try #require(app.buttons["Done"].waitForExistence(timeout: 10))
      if app.buttons["Try again"].exists { try press("Try again") }
    }
    #expect(app.buttons["Done"].exists)
    #expect(!app.buttons["Try again"].exists)
  }

  private static func noLine(for operations: [String]) -> [[String: Any]] {
    operations.map { ["operation": $0, "status": 0] }
  }

  /// The test's questions, in the order the school asked them.
  private func questions() throws -> [(words: String, firstChoice: String)] {
    let answers = try #require(try study()["answers"] as? [[String: Any]])
    let asked = answers.lazy.filter { $0["operation"] as? String == "seeTestToTake" }
      .compactMap { ($0["body"] as? [String: Any])?["data"] as? [String: Any] }
      .compactMap { ($0["open"] as? [String: Any])?["questions"] as? [[String: Any]] }.first

    return try #require(asked).map {
      (
        words: $0["question"] as? String ?? "",
        firstChoice: ($0["options"] as? [String])?.first ?? "True"
      )
    }
  }

  private func study() throws -> [String: Any] {
    let file = try #require(
      Bundle(for: StudentToken.self).url(forResource: "study", withExtension: "json"))
    return try #require(
      JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
  }

  /// `first` come before what the school answered.
  private func start(first: [[String: Any]]) throws {
    var stored = try study()
    let theirs = try #require(stored["answers"] as? [[String: Any]])
    stored["answers"] = first + theirs
    app.launchEnvironment["ZOONK_STORED_PERSON"] = String(
      decoding: try JSONSerialization.data(withJSONObject: stored), as: UTF8.self)
    app.launch()
  }

  /// Any space may be a no-break one, such as a number's before its unit.
  private func saying(_ words: String) -> String { words.replacing(" ", with: "?") }

  private func find(_ words: String) throws {
    let says = NSPredicate(format: "label LIKE %@", "*\(saying(words))*")
    let line = app.staticTexts.matching(says).firstMatch
    let group = app.otherElements.matching(says).firstMatch
    let end = Date.now.addingTimeInterval(10)
    while !line.exists, !group.exists, .now < end {
      RunLoop.current.run(until: .now.addingTimeInterval(0.25))
    }
    try #require(line.exists || group.exists, "Expected “\(words)”")
  }

  private func press(_ label: String, within seconds: TimeInterval = 10) throws {
    let button = app.buttons.matching(
      NSPredicate(format: "label LIKE %@", "\(saying(label))*")
    ).firstMatch
    try #require(button.waitForExistence(timeout: seconds), "Expected a “\(label)” button")
    button.tap()
  }
}

private final class StudentToken {}
