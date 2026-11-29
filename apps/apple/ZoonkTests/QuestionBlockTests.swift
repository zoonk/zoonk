import XCTest

@testable import Zoonk

final class QuestionBlockStateTests: XCTestCase {
  func testResumesAtTheFirstUnansweredQuestion() {
    let state = QuestionBlockState(questions: [
      makeQuestion("a", answered: .init(blank: false, isCorrect: true)),
      makeQuestion("b"),
      makeQuestion("c"),
    ])

    XCTAssertEqual(state.index, 1)
    XCTAssertEqual(state.phase, .answering)
    XCTAssertEqual(state.segments, [.right, .current, .ahead])
  }

  func testFullyAnsweredBlockWaitsForFinish() {
    let state = QuestionBlockState(questions: [
      makeQuestion("a", answered: .init(blank: false, isCorrect: false))
    ])

    XCTAssertEqual(state.phase, .finishReady)
    XCTAssertNil(state.question)
  }

  func testAnsweringTheLastQuestionMovesToFinishing() {
    var state = QuestionBlockState(questions: [makeQuestion("a")])

    state.check(SentAnswer(answer: .choice(1), sender: .check, durationMs: 4000))
    state.answered(.choice(1), feedback: makeFeedback(isCorrect: true, level: 2), itemId: "a")
    XCTAssertEqual(state.hyperdrive, 2)
    XCTAssertEqual(state.segments, [.right])

    state.next()
    XCTAssertEqual(state.phase, .finishing)
  }

  func testPlacementAndBlankAnswersReadAsNeitherRightNorWrong() {
    var placement = makeQuestion("a")
    placement.placement = true
    var state = QuestionBlockState(questions: [placement, makeQuestion("b")])

    state.answered(.dontKnow, feedback: makeFeedback(isCorrect: false), itemId: "a")
    state.next()
    state.answered(.dontKnow, feedback: makeFeedback(isCorrect: false, blank: true), itemId: "b")

    XCTAssertEqual(state.segments, [.read, .read])
  }

  func testNetTallyCountsBlanksAsNeitherAndKeepsEarlierVisits() {
    var state = QuestionBlockState(questions: [
      makeQuestion("a", answered: .init(blank: true, isCorrect: false)),
      makeQuestion("b", answered: .init(blank: false, isCorrect: true)),
      makeQuestion("c"),
      makeQuestion("d"),
    ])

    state.answered(.trueFalse(true), feedback: makeFeedback(isCorrect: false), itemId: "c")

    XCTAssertEqual(state.netTally, NetTally(blank: 1, right: 1, wrong: 1))
    XCTAssertEqual(state.netTally.net, 0)
  }

  func testDrillStages() {
    let ideas = PracticeDrill(
      kind: .reteach, lesson: .init(id: "l", ideas: ["One"], title: "T"), timeLimitSeconds: nil)
    let misread = PracticeDrill(kind: .readCarefully, lesson: nil, timeLimitSeconds: nil)
    let gapWithoutIdeas = PracticeDrill(kind: .reteach, lesson: nil, timeLimitSeconds: nil)

    XCTAssertEqual(DrillStage.opening(drill: ideas, isFirstOfDrill: true), .idea)
    XCTAssertEqual(DrillStage.opening(drill: ideas, isFirstOfDrill: false), .open)
    XCTAssertEqual(DrillStage.opening(drill: misread, isFirstOfDrill: true), .open)
    XCTAssertEqual(DrillStage.opening(drill: misread, isFirstOfDrill: false), .open)
    XCTAssertEqual(DrillStage.opening(drill: gapWithoutIdeas, isFirstOfDrill: true), .open)
  }
}

@MainActor
final class QuestionBlockRunTests: XCTestCase {
  func testAnswerThenFinishPublishesTheCompletion() async throws {
    let client = FakeQuestionBlockClient(answers: [
      .success(.answered(makeFeedback(isCorrect: true)))
    ])
    let run = QuestionBlockRun(detail: makeDetail(["a"]), client: client)

    await run.submit(.choice(0))
    guard case .feedback(let answer, _) = run.state.phase else {
      return XCTFail("expected feedback")
    }
    XCTAssertEqual(answer, .choice(0))

    await run.next()
    guard case .finished = run.state.phase else { return XCTFail("expected finished") }
    let finishes = await client.finishes
    XCTAssertEqual(finishes, 1)
  }

  func testTryAgainSendsTheFailedAnswerAsItsSenderWhateverIsPicked() async {
    let client = FakeQuestionBlockClient(answers: [
      .failure(APIError.network), .failure(QuestionBlockWriteObsolete()),
    ])
    let run = QuestionBlockRun(detail: makeDetail(["a"]), client: client)
    run.draft = .choice(2)

    await run.submit(.dontKnow, by: .notSure)
    await run.retryAnswer()

    let sent = await client.sent
    XCTAssertEqual(sent, [.dontKnow, .dontKnow])
    XCTAssertEqual(run.state.phase.checking, .notSure)
  }

  func testTryAgainSendsTheTimeTheAnswerTookWhenFirstSent() async {
    var seconds: TimeInterval = 0
    let client = FakeQuestionBlockClient(answers: [
      .failure(APIError.network), .failure(QuestionBlockWriteObsolete()),
    ])
    let run = QuestionBlockRun(
      detail: makeDetail(["a"]), client: client, now: { Date(timeIntervalSince1970: seconds) })

    seconds = 30
    await run.submit(.choice(0))
    seconds = 90
    await run.retryAnswer()

    let durations = await client.durations
    XCTAssertEqual(durations, [30_000, 30_000])
  }

  func testCheckAgainAfterAFailedSaveSendsTheTimeAnUnchangedAnswerFirstTook() async {
    var seconds: TimeInterval = 0
    let client = FakeQuestionBlockClient(answers: [
      .failure(APIError.network), .failure(APIError.network),
      .failure(QuestionBlockWriteObsolete()),
    ])
    let run = QuestionBlockRun(
      detail: makeDetail(["a"]), client: client, now: { Date(timeIntervalSince1970: seconds) })

    seconds = 30
    await run.submit(.choice(0))
    XCTAssertEqual(run.state.saveFailures, 1)
    seconds = 90
    await run.submit(.choice(0))
    XCTAssertEqual(run.state.saveFailures, 2)
    seconds = 100
    await run.submit(.choice(1))

    let durations = await client.durations
    XCTAssertEqual(durations, [30_000, 30_000, 100_000])
  }

  func testTryAgainAfterAFailedTimeUpKeepsTheWholeTimeBox() async {
    var seconds: TimeInterval = 0
    var question = makeQuestion("a")
    question.drill = PracticeDrill(kind: .timed, lesson: nil, timeLimitSeconds: 45)
    question.mistakeId = "m"
    let client = FakeQuestionBlockClient(answers: [
      .failure(APIError.network), .failure(QuestionBlockWriteObsolete()),
    ])
    let run = QuestionBlockRun(
      detail: makeDetail(questions: [question]), client: client,
      now: { Date(timeIntervalSince1970: seconds) })

    seconds = 45
    await run.timeUp()
    seconds = 90
    await run.retryAnswer()

    let durations = await client.durations
    XCTAssertEqual(durations, [45_000, 45_000])
    XCTAssertEqual(run.state.phase.checking, .timer)
  }

  func testAnswerIsIgnoredWhileCheckingOrGraded() async {
    let client = FakeQuestionBlockClient(answers: [
      .success(.answered(makeFeedback(isCorrect: true)))
    ])
    let run = QuestionBlockRun(detail: makeDetail(["a", "b"]), client: client)

    await run.submit(.choice(0))
    await run.submit(.choice(1))

    let sent = await client.sent
    XCTAssertEqual(sent, [.choice(0)])
  }

  func testBlockNotActiveAsksTheHostToRefresh() async {
    let client = FakeQuestionBlockClient(answers: [.success(.blockNotActive)])
    let run = QuestionBlockRun(detail: makeDetail(["a"]), client: client)

    await run.submit(.choice(0))

    XCTAssertTrue(run.needsRefresh)
  }

  func testAnAnswerForALearnerWhoIsGoneShowsNothing() async {
    let client = FakeQuestionBlockClient(answers: [.failure(QuestionBlockWriteObsolete())])
    let run = QuestionBlockRun(
      detail: makeDetail(["a"]), client: client, now: { Date(timeIntervalSince1970: 0) })

    await run.submit(.choice(0))

    XCTAssertEqual(
      run.state.phase, .checking(SentAnswer(answer: .choice(0), sender: .check, durationMs: 0)),
      "no grade, no failure, no retry for someone else")
  }

  func testLeaveBlankSentWithCheckIsChecksRequestAndNotSureIsItsOwn() async {
    let client = FakeQuestionBlockClient(answers: [
      .failure(QuestionBlockWriteObsolete()), .failure(QuestionBlockWriteObsolete()),
    ])
    let check = QuestionBlockRun(detail: makeDetail(["a"]), client: client)
    let notSure = QuestionBlockRun(detail: makeDetail(["a"]), client: client)

    await check.submit(.dontKnow)
    await notSure.submit(.dontKnow, by: .notSure)

    XCTAssertEqual(check.state.phase.checking, .check)
    XCTAssertEqual(notSure.state.phase.checking, .notSure)
  }

  func testFailedFinishOffersItAgain() async {
    let client = FakeQuestionBlockClient(
      answers: [.success(.answered(makeFeedback(isCorrect: true)))], finishFails: true)
    let run = QuestionBlockRun(detail: makeDetail(["a"]), client: client)

    await run.submit(.choice(0))
    await run.next()

    XCTAssertEqual(run.state.phase, .finishFailed)
  }

  func testTimedOutDrillSendsDontKnowWithTheWholeTimeBox() async {
    var question = makeQuestion("a")
    question.drill = PracticeDrill(kind: .timed, lesson: nil, timeLimitSeconds: 30)
    question.mistakeId = "m"
    let client = FakeQuestionBlockClient(answers: [
      .success(.answered(makeFeedback(isCorrect: false)))
    ])
    let run = QuestionBlockRun(
      detail: makeDetail(questions: [question]), client: client,
      now: { Date(timeIntervalSince1970: 0) })

    await run.timeUp()

    let sent = await client.sent
    let durations = await client.durations
    XCTAssertTrue(run.timedOut)
    XCTAssertEqual(sent, [.dontKnow])
    XCTAssertEqual(durations, [30_000])
  }

  func testTheBuddyTalksAboutAGapsLessonOnItsIdeasThenAboutTheQuestion() {
    let lesson = PracticeDrill.Lesson(id: "l", ideas: ["Idea"], title: "Lesson")
    var question = makeQuestion("a")
    question.drill = PracticeDrill(kind: .reteach, lesson: lesson, timeLimitSeconds: nil)
    question.mistakeId = "m"
    let run = QuestionBlockRun(
      detail: makeDetail(questions: [question]), client: FakeQuestionBlockClient(answers: []))

    XCTAssertEqual(run.askTarget, .lesson(lesson))

    run.startDrill()
    XCTAssertEqual(
      run.askTarget,
      .question(itemId: "a", question: "Question a", blockId: "block", answered: false))
  }

  func testNoBuddyOnAPlacementQuestionNorOnATimedOneBeforeItsAnswer() async {
    var placement = makeQuestion("a")
    placement.placement = true
    let placed = QuestionBlockRun(
      detail: makeDetail(questions: [placement]), client: FakeQuestionBlockClient(answers: []))
    XCTAssertNil(placed.askTarget)

    var timed = makeQuestion("b")
    timed.drill = PracticeDrill(kind: .timed, lesson: nil, timeLimitSeconds: 30)
    timed.mistakeId = "m"
    let run = QuestionBlockRun(
      detail: makeDetail(questions: [timed]),
      client: FakeQuestionBlockClient(answers: [
        .success(.answered(makeFeedback(isCorrect: false)))
      ]))

    XCTAssertNil(run.askTarget, "the clock never waits on the buddy")
    await run.timeUp()
    XCTAssertEqual(
      run.askTarget,
      .question(itemId: "b", question: "Question b", blockId: "block", answered: true))
  }
}

final class PracticeModelTests: XCTestCase {
  func testAnswersEncodeInTheAPIShape() throws {
    let encoder = JSONEncoder()
    encoder.outputFormatting = .sortedKeys

    XCTAssertEqual(
      String(decoding: try encoder.encode(PracticeAnswer.choice(2)), as: UTF8.self),
      #"{"selectedIndex":2}"#)
    XCTAssertEqual(
      String(decoding: try encoder.encode(PracticeAnswer.dontKnow), as: UTF8.self),
      #"{"dontKnow":true}"#)
    XCTAssertEqual(
      String(decoding: try encoder.encode(PracticeAnswer.order([1, 0])), as: UTF8.self),
      #"{"order":[1,0]}"#)
    XCTAssertEqual(
      String(decoding: try encoder.encode(PracticeAnswer.matches([1, 0])), as: UTF8.self),
      #"{"matches":[1,0]}"#, "a test's match sends no misses, so core grades it as before")
    XCTAssertEqual(
      String(
        decoding: try encoder.encode(
          PracticeAnswer.matches(
            [1, 0], misses: [MatchTry(left: 0, right: 0), MatchTry(left: 1, right: 0)])),
        as: UTF8.self),
      #"{"matches":[1,0],"misses":[{"left":0,"right":0},{"left":1,"right":0}]}"#)
  }

  func testPartialPicksAreNeverAnAnswer() {
    let partial = PracticeAnswer.partial([2, nil])

    XCTAssertNil(partial.complete)
    XCTAssertEqual(PracticeAnswer.matches([2, 0]).complete, .matches([2, 0]))
    XCTAssertThrowsError(try JSONEncoder().encode(partial), "a partial answer is never sent")

    let pairing = PracticeAnswer.pairing([1, nil], misses: [MatchTry(left: 1, right: 1)])
    XCTAssertNil(pairing.complete)
    XCTAssertThrowsError(try JSONEncoder().encode(pairing), "a board short of a pair is never sent")
  }

  func testAnswersReachTheGeneratedInputs() throws {
    let input: Components.Schemas.QuestionAnswer = try PracticeJSON.recode(
      PracticeAnswer.number(2.5))
    XCTAssertEqual(input.value3?.number, 2.5)

    let choice: Components.Schemas.ChoiceAnswer = try PracticeJSON.recode(
      PracticeAnswer.trueFalse(false))
    XCTAssertEqual(choice.value3?.isTrue, false)
  }

  func testSelectAllAndCountsDecode() throws {
    XCTAssertEqual(try JSONDecoder().decode(PracticeSelect.self, from: Data(#""all""#.utf8)), .all)
    XCTAssertEqual(try JSONDecoder().decode(PracticeSelect.self, from: Data("2".utf8)), .count(2))
    XCTAssertTrue(PracticeSelect.all.isComplete([3]))
    XCTAssertFalse(PracticeSelect.count(2).isComplete([3]))
  }

  func testNumericEntryReadsCommasPointsAndFractions() {
    XCTAssertEqual(NumericEntryParser.parse("2,5", entry: nil), 2.5)
    XCTAssertEqual(NumericEntryParser.parse("1.234,5", entry: nil), 1234.5)
    XCTAssertEqual(NumericEntryParser.parse("2/4", entry: .init(kind: .fraction, places: nil)), 0.5)
    XCTAssertNil(NumericEntryParser.parse("2/0", entry: .init(kind: .fraction, places: nil)))
    XCTAssertNil(NumericEntryParser.parse("2.5", entry: .init(kind: .integer, places: nil)))
    XCTAssertNil(NumericEntryParser.parse("abc", entry: nil))
  }

  func testNumericEntryReadsNumbersLikeALessonsAnswerField() {
    let lessons = formattingLocale(currentCourseCatalogLanguage())

    for text in ["12,000", "1,234,567", "12.000", "0,125", "1.234,5"] {
      XCTAssertEqual(
        NumericEntryParser.parse(text, entry: nil), parseLocalizedNumber(text, locale: lessons),
        text)
    }
  }

  func testNumericDraftShowsAsTextThatReadsBackTheSameNumber() {
    let typed = [2.5, 1234.5, 12, 0.1, -7.25, 0.000123456789, 3.14159265358979, 1_000_000_000]

    for identifier in ["en_US", "pt_BR", "de_DE"] {
      let locale = Locale(identifier: identifier)

      for number in typed {
        let text = NumericEntryParser.text(for: .number(number), locale: locale)
        XCTAssertEqual(
          NumericEntryParser.parse(text, entry: nil, locale: locale), number,
          "\(identifier): \(text)")
      }
    }

    XCTAssertEqual(
      NumericEntryParser.text(for: .number(1234.5), locale: Locale(identifier: "pt_BR")), "1234,5")
    XCTAssertEqual(NumericEntryParser.text(for: nil), "")
    XCTAssertEqual(NumericEntryParser.text(for: .dontKnow), "")
  }
}

func makeQuestion(_ id: String, answered: PracticeAnsweredMark? = nil) -> PracticeQuestion {
  var question = PracticeQuestion(
    itemId: id, format: .multipleChoice, question: "Question \(id)", options: ["A", "B", "C"])
  question.answered = answered
  return question
}

func makeFeedback(isCorrect: Bool, blank: Bool = false, level: Int = 1) -> PracticeFeedback {
  PracticeFeedback(
    blank: blank, correctAnswer: .choice(0), explanation: nil,
    hyperdrive: .init(level: level, streak: 1),
    isCorrect: isCorrect, mistakeFixed: false, pauseSuggested: false, reinforcementLessons: nil,
    savedToNotebook: false, transcript: nil, trap: nil, workedSteps: [])
}

private func makeDetail(_ ids: [String]) -> QuestionBlockDetail {
  makeDetail(questions: ids.map { makeQuestion($0) })
}

private func makeDetail(questions: [PracticeQuestion]) -> QuestionBlockDetail {
  QuestionBlockDetail(
    block: PracticeBlock(
      capsules: [], checkpoint: nil, estimatedMinutes: 5,
      fullReview: false, id: "block", kind: .practice, mistakesOnly: false, netScored: false,
      practiceNumber: nil, questions: 3, status: .active, title: nil, topics: []),
    hints: true, questions: questions, trueFalseLabels: .trueFalse)
}

private actor FakeQuestionBlockClient: QuestionBlockClient {
  private var answers: [Result<StudyAnswerOutcome, Error>]
  private let finishFails: Bool
  private(set) var sent: [PracticeAnswer] = []
  private(set) var durations: [Int] = []
  private(set) var finishes = 0

  init(answers: [Result<StudyAnswerOutcome, Error>], finishFails: Bool = false) {
    self.answers = answers
    self.finishFails = finishFails
  }

  func answer(itemId: String, answer: PracticeAnswer, durationMs: Int) async throws
    -> StudyAnswerOutcome
  {
    sent.append(answer)
    durations.append(durationMs)
    return try answers.removeFirst().get()
  }

  func finish() async throws -> Components.Schemas.StudyBlockCompletion {
    finishes += 1
    if finishFails { throw APIError.network }
    return try JSONDecoder().decode(
      Components.Schemas.StudyBlockCompletion.self, from: Data(completionJSON.utf8))
  }
}

private let completionJSON = #"""
  {"blockId":"block","brainPower":10,"capsulesOpened":0,"ceremony":null,"certificates":[],"checkpoint":null,
   "blocks":[],"dayProgress":{"catchUp":null,"lead":"done","lessonsComing":false,"percent":33},"sessionId":"s1","goalId":null,"finishedChapterId":null,"deferredLessonsCount":0,"minutes":{"dailyGoal":30,"done":10,"left":20,"planned":30},"next":null,"completedMissions":[],"correct":1,"fullMeal":{"bonus":0,"paid":false},"milestones":[],"missions":[],
   "netScore":null,"nextBlockId":null,"reached":{"energy":null,"level":null},"sessionBar":{"completed":1,"total":3},
   "reminderOffer":null,"sessionCompleted":false,"testOutOffer":null,"topHyperdrive":1,"total":1}
  """#

final class MatchPickingTests: XCTestCase {
  func testAMissKeepsTheCardPickedFirstSoItsNextPartnerIsOneTapAway() {
    var picking = MatchPicking()
    let key = [1, 0]
    let goesTogether = { (attempt: MatchTry) in key[attempt.left] == attempt.right }

    XCTAssertNil(picking.tap(.right(0), goesTogether: goesTogether))
    let miss = picking.tap(.left(0), goesTogether: goesTogether)
    XCTAssertEqual(miss?.attempt, MatchTry(left: 0, right: 0))
    XCTAssertEqual(miss?.isRight, false)
    XCTAssertEqual(picking.selected, .right(0))
    XCTAssertTrue(picking.isMissed(.left(0)))

    let pair = picking.tap(.left(1), goesTogether: goesTogether)
    XCTAssertEqual(pair?.attempt, MatchTry(left: 1, right: 0))
    XCTAssertEqual(pair?.isRight, true)
    XCTAssertNil(picking.selected)
    XCTAssertNil(picking.miss)
  }

  func testAKeptPairCuesForItsMomentThenSettlesOnItsNumberAndALaterPairKeepsItsOwn() {
    var picking = MatchPicking()
    let goesTogether = { (attempt: MatchTry) in attempt.left == attempt.right }

    _ = picking.tap(.left(0), goesTogether: goesTogether)
    _ = picking.tap(.right(0), goesTogether: goesTogether)
    XCTAssertEqual(picking.kept(.left(0), pair: 1), .right)
    XCTAssertEqual(picking.kept(.right(0), pair: 1), .right)

    _ = picking.tap(.left(1), goesTogether: goesTogether)
    XCTAssertEqual(picking.kept(.left(0), pair: 1), .right, "another tap leaves the cue its moment")

    let firstLock = picking.lockCount
    _ = picking.tap(.right(1), goesTogether: goesTogether)
    XCTAssertEqual(picking.kept(.left(0), pair: 1), .done(1))
    picking.endLock(firstLock)
    XCTAssertEqual(picking.kept(.right(1), pair: 2), .right)

    picking.endLock(picking.lockCount)
    XCTAssertEqual(picking.kept(.right(1), pair: 2), .done(2))
  }

  func testTheSameSideMovesTheSelectionAndTheSameCardClearsIt() {
    var picking = MatchPicking()

    XCTAssertNil(picking.tap(.left(0), goesTogether: { _ in true }))
    XCTAssertNil(picking.tap(.left(1), goesTogether: { _ in true }))
    XCTAssertEqual(picking.selected, .left(1))
    XCTAssertNil(picking.tap(.left(1), goesTogether: { _ in true }))
    XCTAssertNil(picking.selected)
  }

  func testOnAHeldBoardATapOnAPairedCardUndoesThePairAndPicksIt() {
    var picking = MatchPicking()

    XCTAssertNil(picking.tapHeld(.left(0), pairs: [nil, nil]))
    let paired = picking.tapHeld(.right(1), pairs: [nil, nil])
    XCTAssertEqual(paired?.pairs, [1, nil])
    XCTAssertEqual(paired?.attempt, MatchTry(left: 0, right: 1))
    XCTAssertEqual(paired?.isUndone, false)

    let undone = picking.tapHeld(.right(1), pairs: [1, nil])
    XCTAssertEqual(undone?.pairs, [nil, nil])
    XCTAssertEqual(undone?.attempt, MatchTry(left: 0, right: 1))
    XCTAssertEqual(undone?.isUndone, true)
    XCTAssertEqual(picking.selected, .right(1))

    XCTAssertEqual(picking.tapHeld(.left(1), pairs: [nil, nil])?.pairs, [nil, 1])
    XCTAssertNil(picking.selected)
  }

  func testEscapeLetsGoOfThePickedCard() {
    var picking = MatchPicking()
    _ = picking.tap(.left(0), goesTogether: { _ in false })
    _ = picking.tap(.right(0), goesTogether: { _ in false })

    picking.drop()

    XCTAssertNil(picking.selected)
    XCTAssertNil(picking.miss)
  }

  func testACardsOwnStopStandsInForTheLinesStop() {
    XCTAssertEqual(
      MatchAnnouncement.matched("lunch", "qui di fronte.", matched: 1, total: 5),
      "Matched lunch with qui di fronte. Pairs matched: 1 of 5.")
    XCTAssertEqual(
      MatchAnnouncement.missed("Va bene!", "lunch"), "Va bene! and lunch don't go together.")
    XCTAssertEqual(
      MatchAnnouncement.unmatched("lunch", "Va bene?"),
      "Unmatched lunch and Va bene?")
  }

  @MainActor
  func testTheVerdictNamesEachCardsFirstWrongTryForTheFirstFewCards() {
    let cards = (left: ["a", "b", "c", "d", "e"], right: ["1", "2", "3", "4", "5"])
    let misses = MatchMisses(
      [
        MatchTry(left: 1, right: 0), MatchTry(left: 1, right: 2), MatchTry(left: 4, right: 9),
        MatchTry(left: 0, right: 3), MatchTry(left: 2, right: 4), MatchTry(left: 3, right: 1),
      ]
    ) { card in
      let side = card.side == .left ? cards.left : cards.right
      return side.indices.contains(card.index)
        ? RichInline(text: AttributedString(side[card.index])) : nil
    }

    XCTAssertEqual(misses.said, "You first matched:\nb → 1\na → 4\nc → 5")
    XCTAssertNil(MatchMisses([]) { _ in nil }.said)
  }
}
