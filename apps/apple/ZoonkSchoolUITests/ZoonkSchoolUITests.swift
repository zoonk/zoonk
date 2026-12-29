import Foundation
import Testing
import XCUIAutomation

/// The app as each of the three, on a seeded school's own answers.
@Suite(.serialized)
@MainActor
struct ZoonkSchoolUITests {
  private let app = XCUIApplication()

  @Test(arguments: [
    ("teacher", ["Today", "Classes", "Messages"]), ("student", ["Today", "Subjects"]),
    ("family", ["Today", "Messages"]), ("town", ["Today"]),
  ])
  func eachPersonHasTheirOwnPlaces(person: String, places: [String]) throws {
    try start(as: person)
    defer { app.terminate() }

    try #require(app.staticTexts["Today"].waitForExistence(timeout: 30))
    #expect(app.tabBars.buttons.allElementsBoundByIndex.map(\.label) == places)
    look(person)

    for place in places.dropFirst() {
      app.tabBars.buttons[place].tap()
      #expect(app.navigationBars[place].waitForExistence(timeout: 5))
    }
  }

  @Test func aTownsOfficeOpensOnItsSchoolsAndOneOfThem() throws {
    try start(as: "town")
    defer { app.terminate() }

    #expect(app.staticTexts["Winter math test"].waitForExistence(timeout: 30))
    #expect(app.staticTexts["3 of 7 classes"].exists)
    #expect(!app.staticTexts["The whole school"].exists)
    #expect(app.staticTexts["here, in the 2 schools counted so far"].exists)
    look("town-1-schools")

    // A row's label is all of its words, the crest's letters too.
    app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Alder Elementary")).firstMatch
      .tap()
    try #require(app.staticTexts["Dana Whitlock"].waitForExistence(timeout: 10))
    #expect(app.staticTexts["here, in the 9 classes counted so far"].exists)
    #expect(app.buttons["Email Dana Whitlock"].exists)
    look("town-2-school")
  }

  @Test func whoeverLeadsASchoolReachesWhosMissingAndTheClassThatHasntSaid() throws {
    try start(as: "principal")
    defer { app.terminate() }
    let student = app.buttons["Freya Holm"]
    try #require(student.waitForExistence(timeout: 30))
    look("principal")
    student.tap()
    try #require(app.navigationBars["Freya Holm"].waitForExistence(timeout: 10))
    app.navigationBars.buttons.firstMatch.tap()

    let late = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "June Abbott"))
      .firstMatch
    try #require(late.waitForExistence(timeout: 10))
    late.tap()
    #expect(app.staticTexts["Who’s missing?"].waitForExistence(timeout: 10))
  }

  @Test func aChildGetsInWithTheirClassesCodeAndPictures() throws {
    try start(as: "nobody", with: answers(of: "student"))
    defer { app.terminate() }
    try #require(app.buttons["I’m a student"].waitForExistence(timeout: 30))
    look("enter-1-email")
    app.buttons["I’m a student"].tap()

    let code = app.textFields["Your class’s code"]
    try #require(code.waitForExistence(timeout: 10))
    code.typeText("k7m-2qp")
    try #require(app.buttons["7"].waitForExistence(timeout: 10))
    look("enter-2-numbers")
    app.buttons["7"].tap()

    for picture in ["Sun", "Cat", "Boat", "Sun"] { app.buttons[picture].tap() }
    try verdict("Not those. Try again.")
    look("enter-3-pictures")

    for picture in ["Sun", "Cat", "Boat", "Moon"] { app.buttons[picture].tap() }
    try #require(app.staticTexts["Whose device is this?"].waitForExistence(timeout: 10))
    look("enter-4-device")
    try press("The school’s, You’re logged out tonight")

    #expect(app.tabBars.buttons["Subjects"].waitForExistence(timeout: 10))
    look("today-student")
  }

  @Test func anOlderStudentGetsInWithTheirEmailAtTheSchoolTheyPick() throws {
    try start(as: "nobody", with: answers(of: "student"))
    defer { app.terminate() }
    try press("I’m a student")
    try #require(app.textFields["Your class’s code"].waitForExistence(timeout: 10))
    look("email-1-class-code")
    try press("Use my email")

    let address = app.textFields["What’s your email?"]
    try #require(address.waitForExistence(timeout: 10))
    address.typeText("ava@uni.example")
    look("email-2-address")
    try press("Send me a code")

    let code = app.textFields["Your code"]
    try #require(code.waitForExistence(timeout: 10))
    look("email-3-code")
    code.typeText("123456")
    try #require(app.staticTexts["Which school?"].waitForExistence(timeout: 10))
    look("email-4-schools")
    try press("Riverbend School")
    try press("Mine, You stay logged in for a month")

    #expect(app.tabBars.buttons["Subjects"].waitForExistence(timeout: 10))
  }

  @Test func aFamilyGetsInWithTheAddressTheirSchoolHas() throws {
    try start(as: "nobody", with: answers(of: "family"))
    defer { app.terminate() }
    try press("I’m a parent or guardian")

    let address = app.textFields["Which email does the school have for you?"]
    try #require(address.waitForExistence(timeout: 10))
    address.typeText("Rosa")
    try press("Send me a code")
    try verdict("Write an email address.")
    address.typeText("@example.com")
    try press("Send me a code")

    let code = app.textFields["Your code"]
    try #require(code.waitForExistence(timeout: 10))
    look("enter-5-family-code")
    code.typeText("123456")
    #expect(app.staticTexts["Ava"].waitForExistence(timeout: 10))
    look("today-family")
  }

  @Test func anAdultGetsInAndLogsOutForWhoeverIsNext() throws {
    try start(as: "nobody", with: answers(of: "teacher"))
    defer { app.terminate() }
    let email = app.textFields["Email"]
    try #require(email.waitForExistence(timeout: 30))
    email.tap()
    email.typeText("grace@example.com")
    try press("Continue")

    let code = app.textFields["Code from the email"]
    try #require(code.waitForExistence(timeout: 10))
    code.typeText("111111")
    try verdict("That code isn’t right. Try again.")
    code.typeText("123456")
    try #require(app.tabBars.buttons["Classes"].waitForExistence(timeout: 10))
    look("today-teacher")

    try press("Your account, Grace Lin")
    try press("Log out")
    #expect(app.textFields["Email"].waitForExistence(timeout: 10))
    #expect(!app.tabBars.firstMatch.exists)
  }

  @Test func theAppOpensAgainAsWhoeverWasHereUntilTheSchoolEndsIt() throws {
    app.launchEnvironment["ZOONK_KEEPS_PEOPLE"] = "new"
    try start(as: "family")
    app.launchEnvironment["ZOONK_KEEPS_PEOPLE"] = "1"
    try #require(app.tabBars.buttons["Messages"].waitForExistence(timeout: 30))
    app.terminate()

    let offline = ["whoAmI", "listChildren", "listQuestions"].map {
      ["operation": $0, "status": 0] as [String: Any]
    }
    app.launchEnvironment["ZOONK_STORED_PERSON"] = try json([
      "door": "school", "answers": offline,
    ])
    app.launch()
    #expect(app.tabBars.buttons["Messages"].waitForExistence(timeout: 30))
    #expect(app.staticTexts["This page didn’t load"].waitForExistence(timeout: 10))
    look("no-signal")
    app.terminate()

    let ended: [String: Any] = [
      "operation": "whoAmI", "status": 401, "body": refusal("UNAUTHORIZED"),
    ]
    app.launchEnvironment["ZOONK_STORED_PERSON"] = try json(["door": "school", "answers": [ended]])
    app.launch()
    defer { app.terminate() }
    #expect(app.tabBars.firstMatch.waitForNonExistence(timeout: 10))
    #expect(app.textFields["Email"].waitForExistence(timeout: 10))
  }

  @Test func attendanceWithNoSignalWaitsHereAndIsSentLater() throws {
    try start(
      as: "teacher",
      with: [
        // The line is back once the classes were opened.
        ["operation": "takeAttendance", "after": "listClasses", "body": ["data": try taken()]],
        ["operation": "takeAttendance", "status": 0],
      ])
    defer { app.terminate() }
    try press("Take attendance")
    try press("Amara Osei")
    look("attendance")
    try press("Done")
    #expect(app.staticTexts["Saved on this device"].waitForExistence(timeout: 10))
    #expect(app.buttons["Attendance, 25 of 26"].exists)
    look("attendance-saved-here")

    try press("Your account, Grace Lin")
    try press("Log out")
    try #require(app.alerts["Not everything is sent yet"].waitForExistence(timeout: 10))
    look("attendance-log-out")
    app.alerts.buttons["Stay"].tap()

    app.tabBars.buttons["Classes"].tap()
    try #require(app.navigationBars["Classes"].waitForExistence(timeout: 10))
    try press("Your account, Grace Lin")
    try press("Log out")
    #expect(app.textFields["Email"].waitForExistence(timeout: 10))
    #expect(!app.alerts.firstMatch.exists)
  }

  @Test func aStudentPlaysTheirClassLessonToItsEnd() throws {
    try start(as: "lesson")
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

    for (blue, yellow) in [(4, 6), (6, 9), (10, 15)] {
      try pick("\(blue)?cups of blue")
      try pick("\(yellow)?cups of yellow")
    }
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

  @Test func aStudentsCardAsksBeforeItEndsAnAdultsSession() throws {
    let student = try answers(of: "student").map { answer in
      answer.merging(["token": "student"]) { $1 }
    }
    try start(
      as: "teacher",
      with: [
        [
          "operation": "signInWithScan",
          "body": [
            "data": [
              "token": "student", "endsAt": "2099-01-01T00:00:00.000Z", "classCode": "K7M2QP",
            ]
          ],
        ]
      ] + student)
    defer { app.terminate() }
    try #require(app.tabBars.buttons["Classes"].waitForExistence(timeout: 30))

    try openCard()
    let asks = app.staticTexts["Log Grace Lin out so a student can log in?"]
    try #require(asks.waitForExistence(timeout: 10))
    look("card-adult-here")
    try press("Stay logged in")
    #expect(app.tabBars.buttons["Classes"].waitForExistence(timeout: 10))

    try openCard()
    try #require(asks.waitForExistence(timeout: 10))
    try press("Log out")
    #expect(app.tabBars.buttons["Subjects"].waitForExistence(timeout: 10))
    #expect(!app.tabBars.buttons["Classes"].exists)
  }

  @Test func aTeacherOpensTheSchoolTheirOwnChildGoesTo() throws {
    var who = try #require(try answers(of: "teacher").first)
    var body = try #require(who["body"] as? [String: Any])
    var person = try #require(body["data"] as? [String: Any])
    var schools = try #require(person["schools"] as? [[String: Any]])
    schools.append(
      try #require(schools.first).merging([
        "id": "22222222-2222-4222-8222-222222222222", "name": "Oakfield Primary",
        "color": "#17803d", "isFamily": true, "roles": [Any](), "areas": [String: Any](),
      ]) { $1 })
    person["schools"] = schools
    body["data"] = person
    who["body"] = body

    try start(as: "teacher", with: [who] + answers(of: "family").dropFirst())
    defer { app.terminate() }
    // Their own children come under their day, and under what their school asks.
    try #require(app.staticTexts["About Ava"].firstMatch.waitForExistence(timeout: 30))
    let child = app.staticTexts["Ava"]
    for _ in 0..<3 where !child.exists { app.swipeUp() }
    #expect(child.exists)

    // The school's name leaves the bar to the page's title until the top is back.
    let school = app.buttons["Riverbend School"].firstMatch
    for _ in 0..<5 where !school.exists { app.swipeDown() }
    school.tap()
    let other = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Oakfield Primary"))
      .firstMatch
    try #require(other.waitForExistence(timeout: 10))
    #expect(other.label.contains("Parent or guardian"))
    look("schools")
    other.tap()

    // They teach nothing there, so its classes aren't theirs to open.
    #expect(app.buttons["Oakfield Primary"].waitForExistence(timeout: 10))
    #expect(app.tabBars.buttons["Classes"].waitForNonExistence(timeout: 10))
    #expect(app.tabBars.buttons["Messages"].waitForExistence(timeout: 10))
    look("other-school")
  }

  @Test func anAdultWritesToZoonk() throws {
    let school = try #require(try answers(of: "teacher").first?["body"] as? [String: Any])
    let person = try #require(school["data"] as? [String: Any])
    let schoolID = try #require((person["schools"] as? [[String: Any]])?.first?["id"] as? String)
    // Any other message, topic or school gets no answer.
    try start(
      as: "teacher",
      with: [
        [
          "operation": "writeToZoonk",
          "sent": [
            "message": "The timetable is empty.", "platform": "ios", "schoolId": schoolID,
            "topic": "problem",
          ], "body": ["data": [String: Any]()],
        ]
      ])
    defer { app.terminate() }

    try openHelp()
    #expect(!app.textFields["Email address"].exists)
    try press("Problem")
    let message = app.textViews["Message"].firstMatch
    try #require(message.waitForExistence(timeout: 10))
    message.tap()
    message.typeText("The timetable is empty.")
    look("help")
    try press("Send message")
    #expect(app.staticTexts["Thanks! We got your message."].waitForExistence(timeout: 10))
    try press("Done")
    #expect(app.tabBars.buttons["Classes"].waitForExistence(timeout: 10))
  }

  @Test func loggingOutEverywhereWaitsUntilTheSchoolHeardIt() throws {
    try start(as: "teacher", with: [["operation": "signOutEverywhere", "status": 0]])
    try openHelp()
    try logOutEverywhere()
    try verdict("We couldn’t log you out. Check your connection and try again.")
    look("help-no-signal")
    try press("Cancel")
    #expect(app.tabBars.buttons["Classes"].waitForExistence(timeout: 10))
    app.terminate()

    try start(
      as: "teacher", with: [["operation": "signOutEverywhere", "body": ["data": [String: Any]()]]])
    defer { app.terminate() }
    try openHelp()
    try logOutEverywhere()
    #expect(app.textFields["Email"].waitForExistence(timeout: 10))
    #expect(!app.tabBars.firstMatch.exists)
  }

  private func openHelp() throws {
    try #require(app.buttons["Your account, Grace Lin"].waitForExistence(timeout: 30))
    try press("Your account, Grace Lin")
    look("account-menu")
    try press("Help")
    try #require(app.navigationBars["Help"].waitForExistence(timeout: 10))
  }

  private func logOutEverywhere() throws {
    try press("Log out everywhere")
    let asks = app.alerts["Log out everywhere?"]
    try #require(asks.waitForExistence(timeout: 10))
    look("help-asks")
    asks.buttons["Log out"].tap()
  }

  /// Closes the app first, or XCTest waits for the copy that was open and loses the next test's app.
  private func openCard() throws {
    let card = try #require(URL(string: "https://schools.zoonk.com/card#held"))
    app.terminate()
    app.open(card)
  }

  /// What the API answers somebody from this folder.
  private func answers(of person: String) throws -> [[String: Any]] {
    try #require(try stored(person)["answers"] as? [[String: Any]])
  }

  /// What the school says once it has the attendance.
  private func taken() throws -> Any {
    let answer = try #require(
      answers(of: "teacher").first { $0["operation"] as? String == "takeAttendance" })
    return try #require((answer["body"] as? [String: Any])?["data"])
  }

  private func stored(_ person: String) throws -> [String: Any] {
    let file = try #require(
      Bundle(for: BundleToken.self).url(forResource: person, withExtension: "json"))
    return try #require(
      JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])
  }

  /// Opens the app as somebody from this folder. `answers` come before theirs.
  private func start(as person: String, with answers: [[String: Any]] = []) throws {
    var stored = try stored(person)
    let theirs = try #require(stored["answers"] as? [[String: Any]])
    stored["answers"] = answers + theirs
    app.launchEnvironment["ZOONK_STORED_PERSON"] = try json(stored)
    app.launch()
  }

  private func json(_ value: [String: Any]) throws -> String {
    String(decoding: try JSONSerialization.data(withJSONObject: value), as: UTF8.self)
  }

  private func refusal(_ code: String, reason: String? = nil) -> [String: Any] {
    [
      "error": [
        "code": code, "message": "", "details": reason.map { ["reason": $0] } ?? [:],
      ] as [String: Any]
    ]
  }

  private func press(_ label: String) throws {
    let button = app.buttons[label].firstMatch
    try #require(button.waitForExistence(timeout: 10), "Expected a “\(label)” button")
    button.tap()
  }

  /// A card to match. `?` stands for the space beside a number, which may be a no-break one.
  private func pick(_ card: String) throws {
    let button = app.buttons.matching(NSPredicate(format: "label LIKE %@", card)).firstMatch
    try #require(button.waitForExistence(timeout: 10), "Expected a “\(card)” card")
    button.tap()
  }

  private func write(_ words: String) throws {
    let field = app.textFields.firstMatch
    let box = app.textViews.firstMatch
    try waitUntil("a field to write in") { field.exists || box.exists }
    let shown = field.exists ? field : box
    shown.tap()
    shown.typeText(words)
    try press("Check")
  }

  /// A verdict's words are a line of their own or a group's label.
  private func verdict(_ words: String) throws {
    let holds = NSPredicate(format: "label CONTAINS %@", words)
    let line = app.staticTexts.matching(holds).firstMatch
    let group = app.otherElements.matching(holds).firstMatch
    try waitUntil("“\(words)”") { line.exists || group.exists }
  }

  private func waitUntil(_ what: String, _ isTrue: () -> Bool) throws {
    let end = Date.now.addingTimeInterval(10)
    while !isTrue(), .now < end { RunLoop.current.run(until: .now.addingTimeInterval(0.25)) }
    try #require(isTrue(), "Expected \(what)")
  }

  private func look(_ name: String) {
    Attachment.record(app.screenshot().pngRepresentation, named: "\(name).png")
  }
}

private final class BundleToken {}
