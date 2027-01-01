import Foundation
import Testing
import XCUIAutomation

/// The app as each of the three, on a seeded school's own answers.
@Suite(.serialized)
@MainActor
struct ZoonkSchoolUITests {
  private let app = XCUIApplication()

  @Test(arguments: [
    ("teacher", ["Today", "Classes", "Library", "Messages"]),
    ("principal", ["Today", "School", "Messages", "Results"]),
    ("student", ["Today", "Subjects"]), ("family", ["Today", "Messages"]),
    ("town", ["Today", "Results"]),
  ])
  func eachPersonHasTheirOwnPlaces(person: String, places: [String]) throws {
    try start(as: person)
    defer { app.terminate() }

    try #require(app.tabBars.buttons["Today"].waitForExistence(timeout: 30))
    #expect(app.tabBars.buttons.allElementsBoundByIndex.map(\.label) == places)
    look(person)

    for place in places.dropFirst() {
      app.tabBars.buttons[place].tap()
      #expect(app.navigationBars[place].waitForExistence(timeout: 5))
    }
  }

  @Test func aPrincipalFindsAClassAndAPlaceFromTheirSchool() throws {
    try start(as: "principal")
    defer { app.terminate() }
    try #require(app.tabBars.buttons["School"].waitForExistence(timeout: 30))
    app.tabBars.buttons["School"].tap()
    #expect(named("Students, 59").waitForExistence(timeout: 10))
    #expect(app.buttons["Classes, 4"].exists)
    look("school")

    try press("A name or a class")
    let name = app.textFields["A name or a class"].firstMatch
    try #require(name.waitForExistence(timeout: 10))
    name.tap()
    name.type("7")
    try press("7B")
    #expect(app.navigationBars["7B"].waitForExistence(timeout: 10))

    app.tabBars.buttons["Today"].tap()
    try press("Search")
    let results = app.collectionViews.buttons["Results"].firstMatch
    try #require(results.waitForExistence(timeout: 10))
    results.tap()
    #expect(named("Right answers").waitForExistence(timeout: 10))
  }

  @Test func aTownsOfficeOpensOnItsSchoolsAndOneOfThem() throws {
    try start(as: "town")
    defer { app.terminate() }

    // The one to call first, then the tests, then every school.
    #expect(app.staticTexts["Birch Middle School"].firstMatch.waitForExistence(timeout: 30))
    #expect(app.buttons["See the school"].exists)
    let test = NSPredicate(format: "label CONTAINS %@", "3 of 7 classes")
    #expect(app.buttons.matching(test).firstMatch.exists)
    look("town-1-schools")

    try pick("Alder Elementary")
    try #require(app.buttons["Call Dana Whitlock"].waitForExistence(timeout: 10))
    #expect(app.staticTexts["201 of 212 here"].exists)
    #expect(app.buttons["Email Dana Whitlock"].exists)
    look("town-2-school")
  }

  @Test func whoeverLeadsASchoolReachesTheClassThatHasntSaid() throws {
    try start(as: "principal")
    defer { app.terminate() }
    #expect(app.staticTexts["Everybody’s accounted for so far"].waitForExistence(timeout: 30))
    look("principal")
    try press("1A, attendance not taken")
    #expect(app.staticTexts["Who’s away?"].waitForExistence(timeout: 10))
  }

  @Test func aChildGetsInWithTheirClassesCodeAndPictures() throws {
    try start(as: "nobody", with: answers(of: "student"))
    defer { app.terminate() }
    try #require(app.buttons["I’m a student"].waitForExistence(timeout: 30))
    look("enter-1-email")
    try press("I’m a student")

    let code = app.textFields["Your class’s code"]
    try #require(code.waitForExistence(timeout: 10))
    code.type("k7m-2qp")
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
    try press("I use my email")

    let address = app.textFields["What’s your email?"]
    try #require(address.waitForExistence(timeout: 10))
    address.type("ava@uni.example")
    look("email-2-address")
    try press("Send me a code")

    let code = app.textFields["Your code"]
    try #require(code.waitForExistence(timeout: 10))
    look("email-3-code")
    code.type("123456")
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
    address.type("Rosa")
    try press("Send me a code")
    try verdict("Write an email address.")
    address.type("@example.com")
    try press("Send me a code")

    let code = app.textFields["Your code"]
    try #require(code.waitForExistence(timeout: 10))
    look("enter-5-family-code")
    code.type("123456")
    #expect(app.staticTexts["Ava"].waitForExistence(timeout: 10))
    look("today-family")
  }

  @Test func anAdultGetsInAndLogsOutForWhoeverIsNext() throws {
    try start(as: "nobody", with: answers(of: "teacher"))
    defer { app.terminate() }
    let email = app.textFields["Email"]
    try #require(email.waitForExistence(timeout: 30))
    email.tap()
    email.type("grace@example.com")
    try press("Continue")

    let code = app.textFields["Code from the email"]
    try #require(code.waitForExistence(timeout: 10))
    code.type("111111")
    try verdict("That code isn’t right. Try again.")
    code.type("123456")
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
    #expect(app.buttons["25 of 26 here"].exists)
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

  /// Pressing the time that's already open took every tap back, and a child who was away was saved as
  /// here.
  @Test func pressingTheOpenTimeOfAttendanceKeepsWhoIsAway() throws {
    var roll = try #require(
      answers(of: "teacher").first { $0["operation"] as? String == "seeRoll" })
    var body = try #require(roll["body"] as? [String: Any])
    var data = try #require(body["data"] as? [String: Any])
    let times = [1, 2].map {
      [
        "slot": $0, "classSubjectId": NSNull(), "isTaken": false, "starts": NSNull(),
        "subjectName": NSNull(),
      ] as [String: Any]
    }
    data["every"] = "session"
    data["slot"] = times[0]
    data["slots"] = times
    body["data"] = data
    roll["body"] = body

    try start(as: "teacher", with: [roll])
    defer { app.terminate() }
    try press("Take attendance")
    try press("Amara Osei")
    let menu = app.buttons.matching(NSPredicate(format: "label ENDSWITH %@", ", change"))
      .firstMatch
    try #require(menu.waitForExistence(timeout: 10))
    menu.tap()
    try pick("Morning")
    try press("Done")
    #expect(app.buttons["25 of 26 here"].waitForExistence(timeout: 10))
  }

  @Test func aNoteForTheNextClassOutlivesTheClassItWasWrittenIn() throws {
    // Five minutes before 6A ends, and then after it did.
    let taken = try #require(
      answers(of: "teacher").first {
        $0["operation"] as? String == "listToday" && $0["after"] != nil
      })
    try start(
      as: "teacher", with: [taken.filter { $0.key != "after" }], now: "2026-12-24T21:25:00Z",
      later: "2026-12-24T21:35:00Z")
    defer { app.terminate() }

    try #require(app.tabBars.buttons["Classes"].waitForExistence(timeout: 30))
    app.tabBars.buttons["Classes"].tap()
    try pick("6A")
    try press("Note or photo")
    let note = app.textViews["For next class"].firstMatch
    try #require(note.waitForExistence(timeout: 10))
    note.tap()
    note.type("Bring the jars.")
    look("note-before-the-end")

    XCUIDevice.shared.press(.home)
    app.activate()
    try #require(note.waitForExistence(timeout: 10), "Expected the note to stay open")
    #expect(note.value as? String == "Bring the jars.")
    try press("Done")

    app.tabBars.buttons["Today"].tap()
    try #require(app.staticTexts["Did 6A have class?"].firstMatch.waitForExistence(timeout: 10))
    try press("Note or photo")
    try #require(note.waitForExistence(timeout: 10))
    #expect(note.value as? String == "Bring the jars.")
    look("note-after-the-end")
  }

  @Test func aTeacherFindsAChildsFamilyByName() throws {
    try start(as: "teacher")
    defer { app.terminate() }
    try #require(app.tabBars.buttons["Messages"].waitForExistence(timeout: 30))
    app.tabBars.buttons["Messages"].tap()
    try press("Write")
    let name = app.textFields["A name"].firstMatch
    try #require(name.waitForExistence(timeout: 10))
    name.tap()
    name.type("Ava")
    #expect(
      app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Ava Moss’s family"))
        .firstMatch.waitForExistence(timeout: 10))
    look("find-a-family")
  }

  @Test func aMissingChildIsOverEveryPageAndEveryTask() throws {
    let omar: [String: Any] = [
      "absenceId": "missing", "className": "7B", "isTaken": false, "name": "Omar Saleh",
      "personId": "omar",
    ]
    try start(
      as: "teacher",
      with: [
        [
          "operation": "seeAlarms",
          "body": [
            "data": ["alarms": [omar], "only": NSNull(), "revision": "1", "waiting": 0]
              as [String: Any]
          ],
        ]
      ])
    defer { app.terminate() }
    let asks = app.staticTexts["Where is Omar Saleh (7B)?"].firstMatch
    try #require(asks.waitForExistence(timeout: 30))

    app.tabBars.buttons["Messages"].tap()
    #expect(asks.isHittable)
    app.tabBars.buttons["Today"].tap()
    try press("Take attendance")
    try #require(app.buttons["Done"].firstMatch.waitForExistence(timeout: 10))
    try waitUntil("the missing child over attendance") { asks.isHittable }
    look("alarm-over-attendance")
  }

  @Test func hoursOfferedToFamiliesAreSentOnce() throws {
    try start(
      as: "teacher",
      with: [
        ["operation": "listMyMeetings", "body": ["data": [Any]()]],
        [
          "operation": "offerMeetings", "seconds": 6,
          "body": ["data": ["asked": 1, "times": 1]],
        ],
      ])
    defer { app.terminate() }
    try #require(app.tabBars.buttons["Messages"].waitForExistence(timeout: 30))
    app.tabBars.buttons["Messages"].tap()
    try press("Meetings")
    let hour = app.buttons.matching(
      NSPredicate(format: "label ENDSWITH %@ AND enabled == true", "3:00")
    ).firstMatch
    try #require(hour.waitForExistence(timeout: 10))
    hour.tap()
    try pick("Offer 1 ")
    try press("Send to 6A")
    try waitUntil("a sheet that stays while it sends") { !app.buttons["Close"].isEnabled }
    look("offer-sending")

    try waitUntil("the sheet to go") { !app.buttons["Close"].exists }
    #expect(app.staticTexts["Families can pick a time now"].waitForExistence(timeout: 10))
    let offer = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Offer 1 "))
    #expect(!offer.firstMatch.exists)
  }

  @Test func aStudentPlaysTheirClassLessonToItsEnd() throws {
    try start(as: "lesson")
    defer { app.terminate() }

    try #require(app.staticTexts["What you’ll learn in this lesson"].waitForExistence(timeout: 30))
    look("1-start")
    try press("Continue")
    try press("Continue")

    let mix = "Mix the paint"
    for came in ["The mural's green", "Same green", "Too blue", "All three match", "More yellow"] {
      try press(mix)
      try verdict(came)
      look("2-watched")
      try press("Continue")
    }

    try press("9 scoops")
    try press(mix)
    try verdict("Short on yellow")
    look("3-missed")
    try press("12 scoops")
    try press(mix)
    try verdict("Same green")
    try press("Continue")

    try press("10 scoops")
    try press(mix)
    try verdict("Same green")
    try press("Continue")

    try press("Mix A is more blue")
    try press(mix)
    try verdict("Mix A is bluer")
    try press("Continue")

    // The first miss counts, and says why.
    try press("Same mix")
    try verdict("Two batches would need 6")
    look("4-question")
    for place in ["Too much of the first", "Same mix", "More of the second"] {
      try pick(place)
    }
    try verdict("A mix stays the same only when both amounts are multiplied")
    try press("Continue")
    look("5-map")
    try press("Continue")

    try #require(
      app.staticTexts["2 right answers"].waitForExistence(timeout: 20),
      "Expected the lesson's end with a mark for each thing they put in its place")
    #expect(app.staticTexts["1 to see again"].exists)
    #expect(app.buttons["Done"].isEnabled)
    look("6-end")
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
    let asks = app.staticTexts["Grace Lin, Ava’s teacher"].firstMatch
    let child = app.staticTexts["Ava"].firstMatch
    try #require(app.tabBars.buttons["Messages"].waitForExistence(timeout: 30))
    for line in [asks, child] {
      for _ in 0..<5 where !line.waitForExistence(timeout: 2) { app.swipeUp() }
      #expect(line.exists)
    }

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
    message.type("The timetable is empty.")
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
  /// `later` is the time once the app was left and opened again.
  private func start(
    as person: String, with answers: [[String: Any]] = [], now: String? = nil, later: String? = nil
  ) throws {
    var stored = try stored(person)
    let theirs = try #require(stored["answers"] as? [[String: Any]])
    stored["answers"] = answers + theirs
    if let now { stored["now"] = now }
    stored["later"] = later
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

  /// A button, or a link where it opens the web.
  private func named(_ label: String) -> XCUIElement {
    app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
  }

  private func press(_ label: String) throws {
    let button = app.buttons[label].firstMatch
    try #require(button.waitForExistence(timeout: 10), "Expected a “\(label)” button")
    button.tap()
  }

  /// A button by how its name starts, since it also says what was put there.
  private func pick(_ name: String) throws {
    let button = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch
    try #require(button.waitForExistence(timeout: 10), "Expected a “\(name)” button")
    button.tap()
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
