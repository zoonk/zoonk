import XCTest

@testable import Zoonk

final class MistakePracticeStateTests: XCTestCase {
  func testEmptyPracticeEndsAtOnce() {
    XCTAssertEqual(MistakePracticeState(entries: []).phase, .ended(nil))
  }

  func testGapDrillOpensOnItsIdeaThenItsQuestions() {
    let gap = PracticeDrill(
      kind: .reteach, lesson: .init(id: "l", ideas: ["Idea"], title: "Lesson"))
    var state = MistakePracticeState(entries: [makeEntry("m", drill: gap, questions: ["a", "b"])])

    XCTAssertEqual(state.phase, .idea)
    state.start()
    XCTAssertEqual(state.phase, .answering)

    answer(&state, grade: makeGrade(isCorrect: true))
    state.next()
    XCTAssertEqual(state.phase, .answering, "the idea opens only before the drill's first question")
  }

  func testTheBuddyTalksAboutAGapsLessonOnItsIdeasThenAboutTheQuestion() {
    let lesson = PracticeDrill.Lesson(id: "l", ideas: ["Idea"], title: "Lesson")
    let gap = PracticeDrill(kind: .reteach, lesson: lesson)
    var state = MistakePracticeState(entries: [makeEntry("m", drill: gap, questions: ["a"])])

    XCTAssertEqual(state.askTarget, .lesson(lesson))

    state.start()
    XCTAssertEqual(
      state.askTarget,
      .question(itemId: "a", question: "a", blockId: nil, answered: false, mistakeId: "m"))

    answer(&state, grade: makeGrade(isCorrect: false))
    XCTAssertEqual(
      state.askTarget,
      .question(itemId: "a", question: "a", blockId: nil, answered: true, mistakeId: "m"))
  }

  func testAGapsLessonKeepsItsBuddyWhenTheQuestionHasNone() {
    let lesson = PracticeDrill.Lesson(id: "l", ideas: ["Idea"], title: "Lesson")
    var entry = makeEntry(
      "m", drill: PracticeDrill(kind: .reteach, lesson: lesson),
      questions: ["a"])
    entry.tutorAvailable = false
    var state = MistakePracticeState(entries: [entry])

    XCTAssertEqual(state.askTarget, .lesson(lesson))
    state.start()
    XCTAssertNil(state.askTarget)
  }

  func testMisreadDrillOpensEveryQuestionWithItsAnswers() {
    let misread = PracticeDrill(kind: .readCarefully, lesson: nil)
    var state = MistakePracticeState(entries: [
      makeEntry("m", drill: misread, questions: ["a", "b"])
    ])

    XCTAssertEqual(state.phase, .answering)
    XCTAssertTrue(state.acceptsAnswer)
    answer(&state, grade: makeGrade(isCorrect: false))
    state.next()
    XCTAssertEqual(state.phase, .answering)
    XCTAssertTrue(state.acceptsAnswer)
  }

  func testVerdictsCountNotSureAsNeutral() {
    var state = MistakePracticeState(entries: [makeEntry("m", questions: ["a", "b", "c"])])

    answer(&state, .dontKnow, by: .notSure, grade: makeGrade(isCorrect: false))
    state.next()
    answer(&state, .dontKnow, by: .check, grade: makeGrade(isCorrect: false))
    state.next()

    XCTAssertEqual(state.segments, [.read, .read, .current])
  }

  func testAnswersKeepTheirIdsAcrossQuestions() {
    var state = MistakePracticeState(entries: [
      makeEntry("m1", questions: ["a"]), makeEntry("m2", questions: ["b"]),
    ])

    answer(&state, grade: makeGrade(isCorrect: true))
    state.next()

    answer(&state, grade: makeGrade(isCorrect: false))
    XCTAssertEqual(state.answerIds.count, 2)
  }

  func testFailedAnswerKeepsItForRetryAndTheLastStepEnds() {
    var state = MistakePracticeState(entries: [makeEntry("m", questions: ["a"])])

    let sent = SentAnswer(answer: .choice(1), sender: .check, durationMs: 30_000)
    state.check(sent)
    state.answerFailed()
    XCTAssertEqual(state.phase, .answerFailed(sent))
    XCTAssertTrue(state.acceptsAnswer)
    XCTAssertEqual(state.saveFailures, 1)
    state.check(sent)
    XCTAssertEqual(state.saveFailures, 1)
    state.answerFailed()
    XCTAssertEqual(state.saveFailures, 2)

    answer(&state, .choice(1), grade: makeGrade(isCorrect: true))
    XCTAssertEqual(state.saveFailures, 0)
    state.next()
    XCTAssertEqual(state.phase, .ending)
  }

  /// Another run only while the server says an earlier day's mistake is still open; never in the
  /// day, which goes on.
  func testPracticeAgainFollowsTheServerOutsideTheDay() {
    XCTAssertTrue(MistakePracticeScope.notebook.offersPracticeAgain(hasMorePractice: true))
    XCTAssertTrue(MistakePracticeScope.mock("k").offersPracticeAgain(hasMorePractice: true))
    XCTAssertFalse(MistakePracticeScope.skill("s").offersPracticeAgain(hasMorePractice: false))
    XCTAssertFalse(MistakePracticeScope.notebook.offersPracticeAgain(hasMorePractice: nil))
    XCTAssertFalse(MistakePracticeScope.block("b").offersPracticeAgain(hasMorePractice: true))
  }

  /// The score comes from the run's own answers, so a batch with no summary still ends on it.
  func testTheScoreCountsTheRunsRightAnswers() {
    var state = MistakePracticeState(entries: [makeEntry("m", questions: ["a", "b", "c"])])

    answer(&state, grade: makeGrade(isCorrect: true))
    state.next()
    answer(&state, .dontKnow, by: .notSure, grade: makeGrade(isCorrect: false))
    state.next()
    answer(&state, grade: makeGrade(isCorrect: false))

    XCTAssertEqual(state.rightAnswers, 1)
    XCTAssertEqual(state.answerIds.count, 3)
  }

  private func answer(
    _ state: inout MistakePracticeState, _ answer: PracticeAnswer = .choice(0),
    by sender: AnswerSender = .check,
    grade: MistakePracticeGrade
  ) {
    state.check(SentAnswer(answer: answer, sender: sender, durationMs: 4000))
    state.answered(grade)
  }
}

final class CheckpointDuelTests: XCTestCase {
  func testABossIsWonAtThePassMarkAndLostWhenItCantBeReached() {
    XCTAssertEqual(
      DuelDecision.decide(answered: 3, correct: 3, isDuel: true, passMark: 3, questions: 5), .won)
    XCTAssertEqual(
      DuelDecision.decide(answered: 3, correct: 0, isDuel: true, passMark: 3, questions: 5), .lost)
    XCTAssertNil(
      DuelDecision.decide(answered: 2, correct: 0, isDuel: true, passMark: 3, questions: 5))
    XCTAssertNil(
      DuelDecision.decide(answered: 5, correct: 0, isDuel: false, passMark: 3, questions: 5))
    XCTAssertNil(
      DuelDecision.decide(answered: 0, correct: 0, isDuel: true, passMark: 0, questions: 0))
  }

  func testTheDuelResumesAtTheFirstUnansweredQuestionAndStopsOnceDecided() throws {
    var state = CheckpointDuelState(load: try makeCheckpoint(passMark: 2, answered: ["a": true]))

    XCTAssertEqual(state.currentQuestion?.itemId, "b")
    XCTAssertFalse(state.isResult)

    state.confirm()
    state.answered(
      .choice(0), isCorrect: true, itemId: "b", reinforcementLessons: nil, transcript: nil,
      setId: nil)
    XCTAssertEqual(
      state.currentQuestion?.itemId, "b", "the verdict stays on its question until Next")
    XCTAssertEqual(state.decision, .won)

    state.next()
    XCTAssertNil(state.currentQuestion)
    XCTAssertTrue(state.isDone)
  }

  func testAFailedAnswerSaysSoAndKeepsTheQuestion() throws {
    var state = CheckpointDuelState(load: try makeCheckpoint(passMark: 2, answered: [:]))

    state.confirm()
    state.failed(.answer)

    XCTAssertEqual(state.failure, .answer)
    XCTAssertFalse(state.isPending)
    XCTAssertEqual(state.currentQuestion?.itemId, "a")
  }

  func testTheWeeksTricksterIsAFightAndAnOlderWeeklySetIsNot() throws {
    var fight = CheckpointDuelState(
      load: try makeCheckpoint(passMark: 2, answered: [:], kind: "weekly", weekly: "trickster"))
    let plain = CheckpointDuelState(
      load: try makeCheckpoint(passMark: 2, answered: [:], kind: "weekly"))

    XCTAssertTrue(fight.isDuel)
    XCTAssertFalse(plain.isDuel)
    XCTAssertEqual(fight.chances, 2, "three questions, two to win: the second miss loses")

    for itemId in ["a", "b"] {
      fight.confirm()
      fight.answered(
        .choice(0), isCorrect: false, itemId: itemId, reinforcementLessons: nil, transcript: nil,
        setId: nil)
    }
    XCTAssertEqual(fight.decision, .lost)
    XCTAssertEqual(fight.misses, 2)
  }

  func testTheStreakCountsRightAnswersInARowFromWhereTheFightResumes() throws {
    var state = CheckpointDuelState(
      load: try makeCheckpoint(passMark: 3, answered: ["a": false, "b": true]))
    XCTAssertEqual(state.streak, 1)

    state.confirm()
    state.answered(
      .choice(0), isCorrect: true, itemId: "c", reinforcementLessons: nil, transcript: nil,
      setId: nil)
    XCTAssertEqual(state.streak, 2)
    XCTAssertEqual(state.broken, 2)
  }

  func testAFinishedCheckpointOpensOnItsResult() throws {
    let state = CheckpointDuelState(
      load: try makeCheckpoint(passMark: 2, answered: [:], status: "completed"))
    XCTAssertTrue(state.isResult)
  }

  func testAPassedFightWhosePrizeWasPaidReopensOnItsSavedAnswerRecap() throws {
    var load = try makeCheckpoint(passMark: 2, answered: [:], status: "completed")
    load.checkpoint.result = .init(correct: 2, passed: true, total: 3)
    load.checkpoint.reward.badge = false
    load.checkpoint.reward.brainPower = 13
    load.checkpoint.reward.phaseComplete = false
    let state = CheckpointDuelState(load: load)

    XCTAssertEqual(
      state.resultBeats(for: load.checkpoint, moment: nil),
      [
        .done(
          .init(
            id: "done:checkpoint:s", brainPower: 13, correct: 2, total: 3,
            netScore: nil, seconds: nil, taskKind: .checkpoint))
      ])
    XCTAssertTrue(state.passed(load.checkpoint))
    XCTAssertNil(state.completion)
  }

  func testAFirstWinAndALossStillReopenOnTheirShowdowns() throws {
    for won in [true, false] {
      var load = try makeCheckpoint(passMark: 2, answered: [:], status: "completed")
      let correct = won ? 2 : 1
      load.checkpoint.result = .init(correct: correct, passed: won, total: 3)
      load.checkpoint.reward.badge = won
      let state = CheckpointDuelState(load: load)
      XCTAssertEqual(
        state.resultBeats(for: load.checkpoint, moment: nil),
        [
          .duelOutcome(
            .init(
              id: "duel:checkpoint:s", answered: 3,
              badgeId: won ? "badge" : nil, brainPower: won ? 500 : 0,
              correct: correct, outcome: won ? "won" : "lost", passMark: 2))
        ])
    }
  }

  func testCoreSuppliedDoneAndEarnedBeatsKeepTheirOrder() throws {
    let load = try makeCheckpoint(passMark: 2, answered: ["a": true, "b": true])
    var state = CheckpointDuelState(load: load)
    var payload = try XCTUnwrap(
      JSONSerialization.jsonObject(with: Data(studyBlockCompletionJSON.utf8)) as? [String: Any])
    payload["story"] = [
      "completionId": "00000000-0000-4000-8000-000000000001",
      "version": 1,
      "beats": [
        [
          "kind": "done", "id": "recap", "taskKind": "checkpoint", "brainPower": 13, "correct": 2,
          "total": 3, "seconds": 60, "netScore": NSNull(),
        ],
        ["kind": "level", "id": "level", "brainPower": 400, "color": "yellow", "level": 2],
      ],
    ]
    let completion = try JSONDecoder().decode(
      Components.Schemas.StudyBlockCompletion.self,
      from: JSONSerialization.data(withJSONObject: payload))
    state.finished(completion)
    let moment: BlockMoment = try StudyJSON.recode(completion)

    XCTAssertEqual(
      state.resultBeats(for: load.checkpoint, moment: moment),
      [
        .done(
          .init(
            id: "recap", brainPower: 13, correct: 2, total: 3,
            netScore: nil, seconds: 60, taskKind: .checkpoint)),
        .level(.init(id: "level", brainPower: 400, color: "yellow", level: 2)),
      ])
  }

  private func makeCheckpoint(
    passMark: Int, answered: [String: Bool], status: String = "active", kind: String = "boss",
    weekly: String? = nil
  ) throws
    -> CheckpointLoad
  {
    let questions = ["a", "b", "c"].map { id in
      var question = PracticeQuestion(
        itemId: id, format: .multipleChoice, question: id, options: ["x", "y"])
      question.answered = answered[id].map { PracticeAnsweredMark(blank: false, isCorrect: $0) }
      return question
    }

    let weeklyField = weekly.map { #""weeklyActivity":"\#($0)","# } ?? ""
    let json = #"""
      {"blockId":"b","checklist":[],"kind":"\#(kind)",\#(weeklyField)"mock":false,"nextPhase":null,"passMark":\#(passMark),
       "phase":null,"planItemId":null,"questions":[],"reinforcementLessons":0,"rematch":false,"result":null,
       "retry":null,"reward":{"badge":true,"brainPower":500,"glasses":null,"phaseComplete":true},
       "sessionId":"s","status":"\#(status)","timeLimitMinutes":null,"title":null,"trueFalseLabels":"trueFalse"}
      """#
    let checkpoint = try JSONDecoder().decode(
      Components.Schemas.Checkpoint.self, from: Data(json.utf8))
    return CheckpointLoad(checkpoint: checkpoint, questions: questions, trueFalseLabels: .trueFalse)
  }
}

private func makeEntry(
  _ mistakeId: String,
  drill: PracticeDrill = .init(kind: .retry, lesson: nil),
  questions: [String]
) -> MistakePracticeEntry {
  MistakePracticeEntry(
    cause: nil, drill: drill, mistakeId: mistakeId,
    questions: questions.map {
      PracticeQuestion(itemId: $0, format: .multipleChoice, question: $0, options: ["x", "y"])
    },
    showing: "mistake:\(mistakeId):1")
}

private func makeGrade(isCorrect: Bool) -> MistakePracticeGrade {
  MistakePracticeGrade(
    answerId: UUID().uuidString, correctAnswer: .choice(0), explanation: nil, fixed: false,
    fixedMistakeIds: [], isCorrect: isCorrect, reached: .nothing,
    trap: nil)
}

final class GradedRunTests: XCTestCase {
  func testAFullDraftReopensReadyToSubmit() {
    let saved = ["a", "b"].map {
      PracticeChoiceAnswer(answer: .choice(0), durationMs: 1, itemId: $0)
    }
    let resumed = PracticeAnswerDraft.resumable(saved, questionIds: ["a", "b"])

    XCTAssertEqual(resumed.count, 2)
    XCTAssertEqual(GradedRunStage(answered: resumed.count, asked: 2, total: 2), .readyToSubmit)
  }

  func testADraftForOtherQuestionsStartsOver() {
    let saved = [PracticeChoiceAnswer(answer: .dontKnow, durationMs: 1, itemId: "old")]
    XCTAssertEqual(PracticeAnswerDraft.resumable(saved, questionIds: ["a", "b"]), [])
  }

  func testAResumedDraftKeepsItsRequestIdAndOneForOtherQuestionsGetsANewOne() {
    let key = "test.\(UUID().uuidString)"
    defer { PracticeAnswerDraft.clear(key: key) }

    PracticeAnswerDraft.write(
      [PracticeChoiceAnswer(answer: .choice(0), durationMs: 1, itemId: "a")], key: key)
    let sent = PracticeAnswerDraft.requestId(key: key)

    XCTAssertEqual(PracticeAnswerDraft.resume(key: key, questionIds: ["a", "b"]).count, 1)
    XCTAssertEqual(PracticeAnswerDraft.requestId(key: key), sent)

    XCTAssertEqual(PracticeAnswerDraft.resume(key: key, questionIds: ["c", "d"]), [])
    XCTAssertNotEqual(PracticeAnswerDraft.requestId(key: key), sent)
  }

  func testTextAsTypedStaysOnTheDeviceAndOnlyItsAnswerIsSent() {
    let unfinished = PracticeAnswer.typing("2/", reads: nil)
    let typed = PracticeAnswer.typing("1.", reads: .number(1))

    XCTAssertNil(unfinished.complete, "nothing to check yet")
    XCTAssertEqual(typed.complete, .number(1))
    XCTAssertThrowsError(try JSONEncoder().encode(typed))
  }

  func testStages() {
    XCTAssertEqual(GradedRunStage(answered: 1, asked: 2, total: 2), .asking)
    XCTAssertEqual(GradedRunStage(answered: 2, asked: 2, total: 5), .waiting)
    XCTAssertEqual(GradedRunStage(answered: 0, asked: 0, total: 0), .waiting)
  }
}

extension MistakePracticeStateTests {
  func testLessonReplayKeepsTheOriginalContextAndOptionsInAMixedRun() throws {
    let replay = try mistakeReplayFixture()
    guard case .check(let check) = replay.step.content else {
      return XCTFail("Expected the original check")
    }
    XCTAssertEqual(check.context, "The original passage")
    XCTAssertEqual(check.options.map(\.id), ["right", "wrong"])
    var lesson = makeEntry("lesson", questions: [])
    lesson.lesson = replay
    var state = MistakePracticeState(entries: [
      makeEntry("bank", questions: ["bank-question"]), lesson,
    ])
    XCTAssertEqual(state.steps.count, 2)
    answer(&state, .choice(0), grade: makeGrade(isCorrect: true))
    state.next()
    XCTAssertEqual(state.step?.entry.lesson?.step.id, replay.step.id)
    XCTAssertNil(state.step?.question)
  }

  func testUncheckedReplayDoesNotCountAMissOrAddAnAnswerId() throws {
    var entry = makeEntry("lesson", questions: [])
    entry.lesson = try mistakeReplayFixture()
    var state = MistakePracticeState(entries: [entry])
    var grade = makeGrade(isCorrect: false)
    grade.answerId = nil
    var result = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: nil, feedback: "Compare your answer")
    result.checked = false
    grade.lessonResult = result
    state.checkingLesson()
    state.answeredLesson(grade)
    XCTAssertTrue(state.answerIds.isEmpty)
    XCTAssertEqual(state.segments, [.read])
    state.next()
    XCTAssertEqual(state.phase, .ending)
  }

  func testAReplayTakeTheServerTookBackCountsNeitherWayButStillEndsTheRun() throws {
    var entry = makeEntry("lesson", questions: [])
    entry.lesson = try mistakeReplayFixture()
    var state = MistakePracticeState(entries: [makeEntry("bank", questions: ["a"]), entry])
    answer(&state, grade: makeGrade(isCorrect: true))
    state.next()
    var grade = makeGrade(isCorrect: false)
    grade.answerId = "take"
    state.checkingLesson()
    state.answeredLesson(grade)
    XCTAssertEqual(state.segments, [.right, .wrong])

    state.notCounted("take")
    state.notCounted("unknown")

    XCTAssertEqual(state.segments, [.right, .read])
    XCTAssertEqual(state.countedAnswers, 1)
    XCTAssertEqual(state.rightAnswers, 1)
    XCTAssertEqual(state.answerIds.count, 2, "the run's end still names it, and leaves it out")
  }
}

private func mistakeReplayFixture() throws -> MistakeLessonReplay {
  let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
    .appendingPathComponent(
      "../../android/core/data/src/testFixtures/resources/fixtures/mistake-practice-lesson-entry.json"
    )
  let entry = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any]
  let lesson = try XCTUnwrap(entry?["lesson"])
  return try JSONDecoder().decode(
    MistakeLessonReplay.self, from: JSONSerialization.data(withJSONObject: lesson))
}
