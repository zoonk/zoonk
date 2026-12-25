import Foundation
import Testing

@testable import ZoonkSchoolCore

/// The web's own cases (`apps/schools/src/lib/room/room-run.test.ts`), so a class is counted alike on
/// both.
struct RoomRunTests {
  @Test func aRoomKeptYesterdayIsAskedTodayWithEverybodyInIt() {
    let kept = Room(
      classID: "6A", className: "6A", classSubjectID: "math", day: "2026-12-23", seenBy: "grace",
      languages: ["en"], offersCards: true,
      students: [
        .init(
          id: "ana", name: ShownName(full: "Ana", initials: "A", kept: "Ana", short: "Ana"),
          isAway: true)
      ], set: nil)
    #expect(kept.asked(on: "2026-12-23") == kept)
    let today = kept.asked(on: "2026-12-24")
    #expect(today.day == "2026-12-24")
    #expect(today.here.map(\.id) == ["ana"])
  }

  @Test func aStudentChangesTheirMindUntilTheAnswerIsShownAndNeverAfter() throws {
    var run = try start()
    run.answer(card("ana", 0))
    run.answer(card("ana", 1))
    run.show()
    run.answer(card("ana", 2))
    #expect(run.current.answers["ana"]?.choice == 1)
  }

  @Test(arguments: [[true, false], [false, true, false]])
  func whatTheTeacherTappedStaysWhateverACardSaysBeforeOrAfter(tapped: [Bool]) throws {
    var run = try start()
    for (i, isTapped) in tapped.enumerated() {
      run.answer(card("bo", isTapped || i == 0 ? 2 : 0, isTapped: isTapped))
    }
    #expect(run.current.answers["bo"]?.choice == 2)
    #expect(run.current.answers["bo"]?.isTapped == true)
  }

  @Test func endsAfterFiveAndATestAfterItsLastQuestionWithNoAnswerShown() throws {
    var run = try start()
    for _ in 1...4 {
      run.show()
      run.next()
    }
    #expect(run.asked.count == 5)
    #expect(!run.hasNext)
    run.show()
    run.next()
    #expect(run.isOver)

    var test = try start(testID: "test")
    for _ in 1...5 {
      test.answer(card("ana", 1))
      test.show()
    }
    #expect(test.current.id == "f")
    #expect(!test.current.isShown)
    test.show()
    #expect(test.isOver)
  }

  @Test func movesEachTableByThePartOfItThatGotItAndLeavesOutWhoDidntAnswer() throws {
    var run = try start(teams: [["ana", "bo"], ["cy", "dee", "eli"]])
    run.answer(card("ana", 1))
    run.answer(card("cy", 1))
    run.answer(card("dee", 0))
    run.show()
    #expect(run.places == [1.0 / 6, 0.5 / 6])
  }

  @Test func aRaceAsksSomethingHarderAfterMostGotTheLastOneAndEasierAfterFewDid() {
    let all = (0..<6).map { question("\($0)", level: Double($0)) }
    let left = all.filter { $0.id != "2" }
    let levels = [0.7, 0.3, nil].map {
      RoomRun.pickNextInRace(left, last: all[2], share: $0)?.level
    }
    #expect(levels == [3, 1, 0])
    // One as near below as above: the way it's going wins.
    let around = [question("low", level: 2), question("high", level: 4)]
    #expect(RoomRun.pickNextInRace(around, last: all[2], share: 1)?.id == "high")
  }

  @Test func splitsAClassIntoEvenTables() {
    let class26 = (0..<26).map(String.init)
    let teams = Room.split(4, class26)
    #expect(teams.map(\.count) == [7, 6, 7, 6])
    #expect(teams.flatMap(\.self) == class26)
  }

  @Test func countsHandsForTheClassAndSendsThemForEachChoice() throws {
    var run = try start(usesCards: false)
    run.countHands(1, 12)
    run.countHands(2, 3)
    run.countHands(1, 11)
    #expect(run.current.bars(run.question) == [0, 11, 3])
    #expect(RoomToSend(run, run.current).hands == [0, 11, 3])
    #expect(RoomToSend(try start(), run.current).hands == nil)
  }

  @Test func goesOnInTheSameLessonOnly() throws {
    let run = try start()
    let soon = Date(timeIntervalSince1970: 59 * 60)
    #expect(run.goesOn(at: RoomPlace(classID: "c"), now: soon))
    #expect(run.goesOn(at: RoomPlace(classID: "c", classSubjectID: "s"), now: soon))
    #expect(!run.goesOn(at: RoomPlace(classID: "c", classSubjectID: "other"), now: soon))
    #expect(!run.goesOn(at: RoomPlace(classID: "c", testID: "test"), now: soon))
    #expect(!run.goesOn(at: RoomPlace(classID: "c"), now: Date(timeIntervalSince1970: 60 * 60)))
  }

  private func start(testID: String? = nil, usesCards: Bool = true, teams: [[String]] = []) throws
    -> RoomRun
  {
    let room = Room(
      classID: "c", className: "6A", classSubjectID: "s", day: "2026-12-24", seenBy: "t",
      languages: ["en"], offersCards: true, students: [],
      set: Room.Questions(
        title: "Ratios", skillID: "k", testID: testID, sealed: "x",
        questions: "abcdef".map { question("\($0)", level: 0) }))
    return try #require(
      RoomRun(room, usesCards: usesCards, teams: teams, at: Date(timeIntervalSince1970: 0)))
  }

  private func question(_ id: String, level: Double) -> RoomQuestion {
    RoomQuestion(
      id: id, question: "Which?", options: ["one", "two", "three"], right: 1, level: level)
  }

  private func card(_ student: String, _ choice: Int, isTapped: Bool = false) -> RoomAnswer {
    RoomAnswer(studentID: student, choice: choice, at: Date(), isTapped: isTapped)
  }
}
