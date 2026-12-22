import XCTest

@testable import Zoonk

final class MistakePracticeStateTests: XCTestCase {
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

  func testResumingKeepsTheFullScoreAndSkipsAnAlreadySeenLesson() {
    let gap = PracticeDrill(
      kind: .reteach, lesson: .init(id: "l", ideas: ["Idea"], title: "Lesson"))
    var entry = makeEntry("m", drill: gap, questions: ["pending"])
    entry.ideasFirst = false
    var state = MistakePracticeState(
      entries: [entry],
      progress: [
        .init(answerId: "a", disputed: false, fixed: 1, verdict: .right),
        .init(answerId: "b", disputed: true, fixed: 0, verdict: .wrong),
        .init(answerId: nil, disputed: false, fixed: 0, verdict: .read),
      ])
    XCTAssertEqual(state.phase, .answering)
    XCTAssertEqual(state.step?.question?.itemId, "pending")
    XCTAssertEqual(state.index, 3)
    XCTAssertEqual(state.segments, [.right, .done, .done, .current])
    XCTAssertEqual(state.answerIds, ["a", "b"])

    answer(&state, grade: makeGrade(isCorrect: false))
    state.next()
    XCTAssertEqual(state.phase, .ending)
    XCTAssertEqual(state.segments, [.right, .done, .done, .wrong])
    XCTAssertEqual(state.countedAnswers, 2)
    XCTAssertEqual(state.rightAnswers, 1)
    XCTAssertEqual(state.fixed, 1)
  }

  func testRevealingAnAnswerKeepsItsIdWithoutMarkingItWrong() throws {
    var state = MistakePracticeState(entries: [makeEntry("m", questions: ["a"])])
    var grade = makeGrade(isCorrect: false)
    grade.lessonResult = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: "four", feedback: "Two pairs.")
    grade.lessonResult?.checked = false
    state.checkingLesson()
    state.answeredLesson(grade)
    XCTAssertEqual(state.answerIds, [try XCTUnwrap(grade.answerId)])
    XCTAssertEqual(state.segments, [.done])
    XCTAssertEqual(state.countedAnswers, 1)
    XCTAssertEqual(state.rightAnswers, 0)
  }

  func testResumingAfterAnUncheckedLastStepStillFinishesTheRound() {
    let state = MistakePracticeState(
      entries: [], progress: [.init(answerId: nil, disputed: false, fixed: 0, verdict: .read)])
    XCTAssertEqual(state.phase, .ending)
    XCTAssertEqual(state.countedAnswers, 0)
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

  func testAFinishedCheckpointOpensOnItsResult() throws {
    let state = CheckpointDuelState(
      load: try makeCheckpoint(passMark: 2, answered: [:], status: "completed"))
    XCTAssertTrue(state.isResult)
  }

  func testAReopenedWonDuelKeepsTheMedalTierItsWinsReached() throws {
    let load = try makeCheckpoint(
      passMark: 2, answered: ["a": true, "b": true, "c": true], status: "completed",
      result: #"{"correct":3,"passed":true,"total":3,"wins":25,"brainPower":530}"#)
    let state = CheckpointDuelState(load: load)

    guard case .duelOutcome(let duel) = state.resultBeats(for: load.checkpoint, moment: nil).first
    else { return XCTFail("a won duel reopens on its showdown") }

    XCTAssertEqual(duel.brainPower, 530)
    XCTAssertEqual(duel.wins, 25)
    XCTAssertEqual(MedalTier(wins: duel.wins ?? 1), .gold)
  }

  func testReopeningALossRetainsItsAnswerEarnings() throws {
    let load = try makeCheckpoint(
      passMark: 2, answered: ["a": true, "b": false, "c": false], status: "completed",
      result: #"{"correct":1,"passed":false,"total":3,"brainPower":2}"#)
    let state = CheckpointDuelState(load: load)
    guard case .duelOutcome(let duel) = state.resultBeats(for: load.checkpoint, moment: nil).first
    else { return XCTFail("a lost duel reopens on its showdown") }

    XCTAssertFalse(duel.won)
    XCTAssertEqual(duel.brainPower, 2)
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
            netScore: nil, taskKind: .checkpoint)),
        .level(.init(id: "level", brainPower: 400, color: "yellow", level: 2)),
      ])
  }

  func testALostDuelStillTellsTheMissionItFinished() throws {
    let load = try makeCheckpoint(
      passMark: 2, answered: ["a": true, "b": false, "c": false], status: "completed",
      result: #"{"correct":1,"passed":false,"total":3,"brainPower":2}"#)
    var payload = try XCTUnwrap(
      JSONSerialization.jsonObject(with: Data(studyBlockCompletionJSON.utf8)) as? [String: Any])
    payload["story"] = nil
    payload["onboardingMissions"] = [
      "finished": ["practice"], "next": NSNull(),
      "missions": [
        ["key": "practice", "state": "done", "done": 4, "total": 4, "steps": [String]()]
      ],
    ]
    let moment = try JSONDecoder().decode(
      BlockMoment.self, from: JSONSerialization.data(withJSONObject: payload))

    let beats = CheckpointDuelState(load: load).resultBeats(
      for: load.checkpoint, moment: moment)

    XCTAssertEqual(beats.count, 2)
    guard case .duelOutcome = beats.first, case .onboardingMission(let mission) = beats.last
    else { return XCTFail("the duel's outcome, then the mission it finished") }
    XCTAssertEqual(mission.mission, .practice)
  }

  private func makeCheckpoint(
    passMark: Int, answered: [String: Bool], status: String = "active", kind: String = "boss",
    weekly: String? = nil, result: String = "null"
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
      {"blockId":"b","checklist":[],"kind":"\#(kind)",\#(weeklyField)"mock":false,"passMark":\#(passMark),
       "stage":null,"planItemId":null,"questions":[],"reinforcementLessons":0,"rematch":false,"result":\#(result),
       "retry":null,"reward":{"badge":true,"brainPower":500,"glasses":null},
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
    cause: nil, drill: drill, ideasFirst: drill.isIdeaFirst, mistakeId: mistakeId,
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

final class PracticeAnswerTests: XCTestCase {
  func testTextAsTypedStaysOnTheDeviceAndOnlyItsAnswerIsSent() {
    let unfinished = PracticeAnswer.typing("2/", reads: nil)
    let typed = PracticeAnswer.typing("1.", reads: .number(1))

    XCTAssertNil(unfinished.complete, "nothing to check yet")
    XCTAssertEqual(typed.complete, .number(1))
    XCTAssertThrowsError(try JSONEncoder().encode(typed))
  }
}

extension MistakePracticeStateTests {
  @MainActor
  func testTheNextMistakeAnswerWaitsForTheDispute() async throws {
    let accountAPI = SwitchingAccountAPI()
    let session = await accountAPI.signedIn(as: "learner-a")
    let api = PracticeAPI(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: OfflineTransport()))
    let store = PracticeStore(api: api, cache: AppCache(session: session))
    let held = HeldDispute()
    let dispute = SpokenTakeDispute(takeId: "take", audio: Data([1]), requests: held.requests)
    dispute.dispute()
    dispute.release()
    try await held.waitForRequest()

    let answer = Task { () -> SpokenTakeDispute.Status? in
      let canSend = await store.waitForMistakeAnswer(after: [dispute])
      return canSend ? dispute.status : nil
    }
    for _ in 0..<1_000 { await Task.yield() }
    held.answer(.done(.disputed(wantsRecording: false)))

    let statusAtSend = await answer.value
    XCTAssertEqual(statusAtSend, .disputed)
  }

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

  func testReopenedNotebookWaitsOnFeedbackWithoutCountingItTwice() throws {
    var entry = makeEntry("lesson", questions: [])
    entry.lesson = try mistakeReplayFixture()
    var grade = makeGrade(isCorrect: true)
    grade.answerId = "lamp"
    grade.lessonResult = LessonStepResult(
      isCorrect: true, answerText: "0.5", correctAnswer: "0.5", feedback: "Divide")
    entry.submitted = .init(answer: .controls(["R": 12]), grade: grade)
    var state = MistakePracticeState(
      entries: [entry, makeEntry("next", questions: ["another"])],
      progress: [.init(answerId: "lamp", disputed: false, fixed: 1, verdict: .right)])
    XCTAssertEqual(state.phase, .lessonFeedback)
    XCTAssertEqual(state.segments, [.right, .ahead])
    XCTAssertEqual(state.step?.entry.submitted?.answer.positions, ["R": 12])
    state.next()
    XCTAssertEqual(state.step?.question?.itemId, "another")
    XCTAssertEqual(state.countedAnswers, 1)
    XCTAssertEqual(state.fixed, 1)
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
    XCTAssertEqual(state.segments, [.done])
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

    XCTAssertEqual(state.segments, [.right, .done])
    XCTAssertEqual(state.countedAnswers, 1)
    XCTAssertEqual(state.rightAnswers, 1)
    XCTAssertEqual(state.answerIds.count, 2, "the run's end still names it, and leaves it out")
  }
}

private func mistakeReplayFixture() throws -> MistakeLessonReplay {
  let url = testSourceURL().deletingLastPathComponent()
    .appendingPathComponent(
      "../../android/core/data/src/testFixtures/resources/fixtures/mistake-practice-lesson-entry.json"
    )
  let entry = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any]
  let lesson = try XCTUnwrap(entry?["lesson"])
  return try JSONDecoder().decode(
    MistakeLessonReplay.self, from: JSONSerialization.data(withJSONObject: lesson))
}
