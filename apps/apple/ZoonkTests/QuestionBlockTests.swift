import SwiftUI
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
    state.answered(.choice(1), feedback: makeFeedback(isCorrect: true), itemId: "a")
    XCTAssertEqual(state.segments, [.right])

    state.next()
    XCTAssertEqual(state.phase, .finishing)
  }

  func testNetTallySkipsEarlierQuizAnswersAndKeepsBlanksNeutral() {
    let quiz = makeQuestion("quiz", answered: .init(blank: false, isCorrect: false))
    var statements = [
      makeQuestion("a"),
      makeQuestion("b", answered: .init(blank: true, isCorrect: false)),
      makeQuestion("c", answered: .init(blank: false, isCorrect: true)),
      makeQuestion("d"),
    ]
    for index in statements.indices {
      statements[index].capsuleKey = "statements"
    }
    let detail = makeDetail(
      questions: [quiz] + statements, capsules: [.init(format: .swipe, key: "statements")])
    var state = QuestionBlockState(questions: detail.questions)

    state.answered(.trueFalse(true), feedback: makeFeedback(isCorrect: false), itemId: "a")

    let tally = state.netTally(in: detail)
    XCTAssertEqual(tally, NetTally(first: true, right: 1, scope: .trueFalse, wrong: 1))
    XCTAssertEqual(tally?.net, 0)
  }

  func testAQuestionPlayedOnItsLessonScreenGoesOnWithThatAnswer() throws {
    var played = makeQuestion("a")
    played.screen = try lessonScreen(kind: "reading")
    var state = QuestionBlockState(questions: [played, makeQuestion("b")])
    XCTAssertNotNil(state.screen)

    state.screenAnswered(.init(blank: false, isCorrect: false))
    XCTAssertEqual(state.segments, [.wrong, .ahead])
    state.next()

    XCTAssertNil(state.screen)
    XCTAssertEqual(state.question?.itemId, "b")
    XCTAssertEqual(state.segments, [.wrong, .current])
  }

  func testAnAnswerNobodyCheckedIsNeitherRightNorWrongAndGoesPastWhatWasAnsweredBefore() {
    var state = QuestionBlockState(questions: [
      makeQuestion("a"),
      makeQuestion("b", answered: .init(blank: false, isCorrect: true)),
      makeQuestion("c"),
    ])

    state.screenAnswered(.init(blank: true, isCorrect: false))
    state.next()

    XCTAssertEqual(state.question?.itemId, "c")
    XCTAssertEqual(state.segments, [.done, .right, .current])
  }

  func testAScreenThisVersionCantPlayLeavesItsQuestionAskedAsItIs() throws {
    var question = makeQuestion("a")
    question.screen = try lessonScreen(kind: "aKindMadeLater")

    XCTAssertNil(QuestionBlockState(questions: [question]).screen)
  }

  private func lessonScreen(kind: String) throws -> LessonReplay {
    try JSONDecoder().decode(
      LessonReplay.self,
      from: Data(
        """
        {"lessonId": "lesson", "language": "en", "targetLanguage": "es", "level": "beginner",
         "step": {"id": "line", "position": 0, "kind": "\(kind)", "exercise": {
           "id": "line", "kind": "\(kind)", "content": {}, "sentence": null, "word": null,
           "wordBankOptions": [], "sentenceWordOptions": [], "readingPromptWords": [],
           "fillBlankOptions": [], "translationOptions": [], "vocabularyOptions": [],
           "matchColumnsRightItems": []}}}
        """.utf8))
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

  func testCheckAgainAfterAFailedSaveSendsTheTimeAnUnchangedAnswerFirstTook() async {
    var seconds: TimeInterval = 0
    let client = FakeQuestionBlockClient(answers: [
      .failure(APIError.network), .failure(APIError.network),
      .failure(QuestionBlockWriteObsolete()),
    ])
    let run = QuestionBlockRun(
      detail: makeDetail(["a"]), client: client, now: { Date(timeIntervalSince1970: seconds) })

    seconds = 10
    run.setActive(false)
    seconds = 20
    run.setActive(true)
    seconds = 30
    await run.submit(.choice(0))
    XCTAssertEqual(run.state.saveFailures, 1)
    seconds = 90
    await run.submit(.choice(0))
    XCTAssertEqual(run.state.saveFailures, 2)
    seconds = 100
    await run.submit(.choice(1))

    let durations = await client.durations
    XCTAssertEqual(durations, [20_000, 20_000, 90_000])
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

  func testFailedFinishOffersItAgain() async {
    let client = FakeQuestionBlockClient(
      answers: [.success(.answered(makeFeedback(isCorrect: true)))], finishFails: true)
    let run = QuestionBlockRun(detail: makeDetail(["a"]), client: client)

    await run.submit(.choice(0))
    await run.next()

    XCTAssertEqual(run.state.phase, .finishFailed)
  }
}

@MainActor @Observable
private final class NumericDraft {
  var answer: PracticeAnswer?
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
    XCTAssertEqual(
      String(decoding: try JSONEncoder().encode(input), as: UTF8.self), #"{"number":2.5}"#)

    let choice: Components.Schemas.ChoiceAnswer = try PracticeJSON.recode(
      PracticeAnswer.trueFalse(false))
    XCTAssertEqual(
      String(decoding: try JSONEncoder().encode(choice), as: UTF8.self), #"{"isTrue":false}"#)
  }

  func testSelectAllAndCountsDecode() throws {
    XCTAssertEqual(try JSONDecoder().decode(PracticeSelect.self, from: Data(#""all""#.utf8)), .all)
    XCTAssertEqual(try JSONDecoder().decode(PracticeSelect.self, from: Data("2".utf8)), .count(2))
    XCTAssertTrue(PracticeSelect.all.isComplete([3]))
    XCTAssertFalse(PracticeSelect.count(2).isComplete([3]))
  }

  func testNumericMistakeKeepsItsRightAnswerThroughTheGeneratedClient() throws {
    let payload = #"""
      {"answerId": null, "correctAnswer": {"number":0.00006}, "formattedAnswer":"0,00006 N",
       "fixed":false, "fixedMistakeIds":[], "isCorrect":false, "lessonResult":null,
       "explanation":null, "mistakeStatus":"open", "reached":{"energy":null,"level":null},
       "requiresLaterDay":false, "trap":null, "workedSteps":["A intensidade é 0,00006 N."]}
      """#
    let grade = MistakePracticeGrade(
      try JSONDecoder().decode(
        Components.Schemas.MistakePracticeFeedback.self, from: Data(payload.utf8)))
    let checked = CheckedQuestion(
      answer: .number(0), question: makeQuestion("force"), labels: .trueFalse,
      isCorrect: grade.isCorrect, correctAnswer: grade.correctAnswer,
      explanation: grade.explanation,
      workedSteps: grade.workedSteps)
    XCTAssertEqual(checked.barAnswer?.said, "0,00006 N")
  }

  @MainActor
  func testTypingBeforeTheCurrencyRedrawKeepsTheAmountAndCaret() async throws {
    try XCTSkipIf(ProcessInfo.processInfo.isMacCatalystApp, "Exercises native iOS text input.")

    @Bindable var draft = NumericDraft()
    let window = try show(
      NumericItemView(
        entry: .init(kind: .decimals, places: 3, locale: "pt_BR"),
        unit: .init(position: .prefix, symbol: "R$"), mark: nil, isLocked: false,
        draft: $draft.answer, onSubmit: { _ in }))
    try await waitForTestCondition {
      self.requestViews(UITextField.self, in: window).first?.isFirstResponder == true
    }
    let field = try XCTUnwrap(requestViews(UITextField.self, in: window).first)

    for key in "-1,234" {
      field.insertText(String(key))
    }

    try await waitForTestCondition { field.text == "−R$\u{00A0}1,234" }
    XCTAssertTrue(field.isFirstResponder)
    XCTAssertEqual(draft.answer?.complete, .number(-1.234))

    field.selectAll(nil)
    field.insertText("-7,234")
    try await waitForTestCondition { field.text == "−R$\u{00A0}7,234" }
    field.deleteBackward()
    XCTAssertEqual(draft.answer?.complete, .number(-7.23))
  }

  func testCurrencyStaysOutOfTheValueThroughEdits() {
    let locale = Locale(identifier: "pt_BR")
    let amount = NumericFieldText("-80", prefix: "R$", locale: locale)
    XCTAssertEqual(amount.displayed, "−R$\u{00A0}80")
    XCTAssertEqual(parseLocalizedNumber(amount.read(amount.displayed), locale: locale), -80)
    XCTAssertEqual(amount.read("−R$80"), "-80")
    XCTAssertEqual(amount.read("−$\u{00A0}80"), "-80")
    XCTAssertEqual(amount.read("−R7$\u{00A0}80"), "-780")
    let sign = NumericFieldText("-", prefix: "R$", locale: locale)
    XCTAssertEqual(sign.read(String(sign.displayed.dropLast())), "")
  }

  func testNumericEntryReadsCommasPointsAndFractions() {
    let portuguese = PracticeNumericEntry(kind: .number, places: nil, locale: "pt")
    XCTAssertEqual(NumericEntryParser.parse("1.234", entry: portuguese), 1234)
    XCTAssertEqual(NumericEntryParser.parse("1,234", entry: portuguese), 1.234)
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

func makeFeedback(isCorrect: Bool, blank: Bool = false) -> PracticeFeedback {
  PracticeFeedback(
    blank: blank, correctAnswer: .choice(0), explanation: nil,
    hyperdrive: .init(streak: 1), isCorrect: isCorrect, mistakeFixed: false,
    savedToNotebook: false, transcript: nil, trap: nil, workedSteps: [])
}

private func makeDetail(_ ids: [String]) -> QuestionBlockDetail {
  makeDetail(questions: ids.map { makeQuestion($0) })
}

private func makeDetail(
  questions: [PracticeQuestion], capsules: [PracticeCapsule] = []
) -> QuestionBlockDetail {
  QuestionBlockDetail(
    block: PracticeBlock(
      capsules: capsules, checkpoint: nil, fullReview: false, id: "block", kind: .practice,
      mistakesOnly: false, netScored: false, title: nil),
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
      Components.Schemas.StudyBlockCompletion.self, from: Data(studyBlockCompletionJSON.utf8))
  }
}

let studyBlockCompletionJSON = #"""
  {"blockId":"block","brainPower":10,"capsulesOpened":0,"ceremony":null,"certificates":[],"checkpoint":null,
   "blocks":[],"dayProgress":{"catchUp":null,"lead":"done","lessonsComing":false,"percent":33},"sessionId":"s1","localDate":"2026-09-30","goalId":null,"finishedChapterId":null,"alternativePosition":null,"held":null,"deferredLessonsCount":0,"minutes":{"dailyGoal":30,"done":10,"left":20,"planned":30},"next":null,"completedMissions":[],"correct":1,"fullMeal":{"bonus":0,"paid":false},"milestones":[],"missions":[],
   "netScore":null,"nextBlockId":null,"reached":{"energy":null,"level":null},"sessionBar":{"completed":1,"total":3},
   "reminderOffer":null,"sessionCompleted":false,"topHyperdrive":1,"total":1}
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
}
