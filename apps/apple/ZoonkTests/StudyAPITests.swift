import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

final class StudyAPITests: XCTestCase {
  func testCompletionStoriesDecodeFromSharedFixtures() throws {
    let url = testSourceURL().deletingLastPathComponent()
      .appendingPathComponent("../../../packages/core/fixtures/completion-stories.json")
    let objects = try XCTUnwrap(
      JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])

    let practiceData = try JSONSerialization.data(
      withJSONObject: XCTUnwrap(objects["mistake-practice"]))
    let practice = try JSONDecoder().decode(
      Components.Schemas.MistakePracticeCompletion.self, from: practiceData)
    guard case .StudyStoryBeatDone(let done)? = practice.story.beats.first else {
      return XCTFail("Expected a Done beat")
    }
    XCTAssertEqual(done.mistakesFixed, 1)

    let blockData = try JSONSerialization.data(withJSONObject: XCTUnwrap(objects["certificate"]))
    let block = try JSONDecoder().decode(
      Components.Schemas.StudyBlockCompletion.self, from: blockData)
    guard case .StudyStoryBeatCertificate(let beat)? = block.story?.value1.beats.last else {
      return XCTFail("Expected a certificate beat")
    }
    XCTAssertEqual(beat.certificate.title, "Quantum physics from scratch")
  }

  @MainActor
  func testSpeechRefusalsSurviveTheRequestBoundary() async throws {
    let transport = StudyRecordingTransport(responses: [
      (.forbidden, #"{"error":{"code":"SIGN_UP_REQUIRED","message":"Sign up"}}"#),
      (
        .tooManyRequests,
        #"{"error":{"code":"SLOW_DOWN","message":"Wait","details":{"retryAfterSeconds":30}}}"#
      ),
      (.unprocessableContent, #"{"error":{"code":"NOT_LANGUAGE","message":"Not a language"}}"#),
    ])
    let voice = VoiceServices(
      clients: APIClientFactory(baseURL: Self.baseURL, transport: transport),
      cache: AppCache(session: .preview(account: .planTestAccount)))
    await voice.player.play(.text("hola", language: "es"), owner: "test")
    XCTAssertEqual(voice.player.state(for: "test"), .failed(.signUpRequired))

    await voice.player.play(.text("adiós", language: "es"), owner: "test")
    guard case .failed(.some(.slowDown)) = voice.player.state(for: "test") else {
      return XCTFail("A rate-limited clip should offer the learner a wait")
    }
    let paper = try await voice.api.speakingPaper(goalId: UUID().uuidString, token: "token")
    XCTAssertNil(paper)
  }

  func testResendingARecordingKeepsItsAttemptID() async throws {
    let transport = StudyRecordingTransport()
    let api = VoiceAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))
    let take = VoiceRecording(audio: Data([1]), durationMs: 800)
    let next = VoiceRecording(audio: Data([1]), durationMs: 800)
    let stepId = UUID().uuidString
    for recording in [take, take, next] {
      _ = try? await api.answerSpokenStep(
        stepId: stepId, studySessionId: nil, recording: recording, token: "token")
    }
    XCTAssertNotEqual(take.attemptId, next.attemptId)
    XCTAssertEqual(transport.sent.value.count, 3)
    for (sent, id) in zip(transport.sent.value, [take.attemptId, take.attemptId, next.attemptId]) {
      XCTAssertTrue(String(decoding: sent.body, as: UTF8.self).contains(id))
    }
  }

  func testAPronunciationTakeSendsItsOwnAttemptID() async throws {
    let transport = StudyRecordingTransport()
    let api = VoiceAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))
    let take = VoiceRecording(audio: Data([1]), durationMs: 800)
    let next = VoiceRecording(audio: Data([1]), durationMs: 800)

    for recording in [take, take, next] {
      _ = try? await api.answerPronunciation(
        reviewId: UUID().uuidString, goalId: UUID().uuidString, roundId: UUID().uuidString,
        recording: recording, token: "token")
    }

    XCTAssertNotEqual(take.attemptId, next.attemptId)
    XCTAssertEqual(
      transport.sent.value.map { Self.formValue("attemptId", in: $0.body) },
      [take.attemptId, take.attemptId, next.attemptId])
  }

  func testASpokenAnswerSendsItsMicrophoneStartOnlyWhenMeasured() async throws {
    let transport = StudyRecordingTransport()
    let api = VoiceAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))
    let measured = VoiceRecording(audio: Data([1]), durationMs: 800, micStartupMs: 640)
    let unmeasured = VoiceRecording(audio: Data([1]), durationMs: 800)

    for recording in [measured, unmeasured] {
      _ = try? await api.answerSpokenStep(
        stepId: UUID().uuidString, studySessionId: nil, recording: recording, token: "token")
      _ = try? await api.answerPronunciation(
        reviewId: UUID().uuidString, goalId: UUID().uuidString, roundId: UUID().uuidString,
        recording: recording, token: "token")
    }

    XCTAssertEqual(
      transport.sent.value.map { Self.formValue("micStartupMs", in: $0.body) },
      ["640", "640", nil, nil])
  }

  func testASpokenMistakeUsesTheSameSkillRoundAsItsRecapAndTypedAnswer() async throws {
    let transport = StudyRecordingTransport()
    let clients = APIClientFactory(baseURL: Self.baseURL, transport: transport)
    let api = PracticeAPI(clients: clients)
    let run = MistakeRun(
      roundId: UUID().uuidString, answerIds: ["earlier"], scope: .skill("skill"), goalId: "goal")
    _ = try? await api.acknowledgeMistakeIdeas(token: "token", mistakeId: "m", run: run)
    _ = try? await api.answerLessonMistake(
      token: "token", mistakeId: "m", stepId: "step", answer: nil, durationMs: 10,
      attemptId: "attempt", run: run)
    _ = try? await VoiceAPI(clients: clients).answerSpokenStep(
      stepId: "step", studySessionId: nil,
      recording: VoiceRecording(audio: Data([1]), durationMs: 800),
      token: "token",
      mistake: .init(
        mistakeId: "m", attemptId: "attempt", run: run, onStale: {}, questionStartedAt: .now))

    let sent = transport.sent.value
    guard sent.count == 3 else { return XCTFail("Missing mistake request") }
    let typed = try XCTUnwrap(sent[1].json["run"] as? NSDictionary)
    for (field, value) in ["roundId": run.roundId, "skillId": "skill", "goalId": "goal"] {
      XCTAssertEqual(sent[0].json[field] as? String, value)
      XCTAssertEqual(typed[field] as? String, value)
      XCTAssertEqual(Self.formValue(field, in: sent[2].body), value)
    }
    XCTAssertEqual(typed["answerIds"] as? [String], ["earlier"])
    XCTAssertEqual(Self.formValue("answerIds", in: sent[2].body), #"["earlier"]"#)
  }

  func testAMockRunNamesOnlyItsMock() async throws {
    let transport = StudyRecordingTransport()
    let api = PracticeAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))
    let mock = MistakePracticeScope.mock("6f0b5a52-63a8-4c1e-9a52-1d1d0c6c9e11")

    let roundId = UUID().uuidString
    _ = try? await api.answerMistake(
      token: "token", mistakeId: "m1", itemId: "i1", showing: "mistake:m1:1", answer: .choice(0),
      durationMs: 1000, attemptId: "a1",
      run: .init(roundId: roundId, answerIds: [], scope: mock, goalId: "g1"))
    _ = try? await api.finishMistakePractice(
      token: "token", run: .init(roundId: roundId, answerIds: ["a1"], scope: mock, goalId: "g1"))
    _ = try? await api.finishMistakePractice(
      token: "token", run: .init(roundId: roundId, answerIds: [], scope: .skill("s1"), goalId: "g1")
    )

    let sent = transport.sent.value.map(\.json)
    let run = try XCTUnwrap(sent.first?["run"] as? NSDictionary)
    XCTAssertEqual(run["roundId"] as? String, roundId)
    XCTAssertEqual(sent[1]["roundId"] as? String, roundId)
    XCTAssertEqual(run["mockId"] as? String, mock.mockId)
    XCTAssertNil(run["goalId"])

    XCTAssertEqual(sent[1]["mockId"] as? String, mock.mockId)
    XCTAssertNil(sent[1]["goalId"])
    XCTAssertEqual(sent[1]["ended"] as? Bool, true)
    XCTAssertEqual(sent[2]["skillId"] as? String, "s1")
    XCTAssertEqual(sent[2]["goalId"] as? String, "g1")
    XCTAssertEqual(sent[2]["includeAllFormats"] as? Bool, true)
  }

  /// A lesson screen this build can't play leaves only its own entry out of the practice: a step
  /// kind it doesn't know, an activity whose canvas it lacks, and a new value inside a kind it knows.
  @MainActor
  func testMistakePracticeLeavesOutOnlyWhatThisBuildCantPlay() async throws {
    let set = try await leftOutPractice([
      try practiceEntry("6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"),
      try practiceEntry("8b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b", kind: "futureKind", content: [:]),
      try practiceEntry(
        "9b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b", kind: "activity", content: futureCanvas),
      try practiceEntry("ab4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b", kind: "hook", content: futureHook),
    ])

    XCTAssertEqual(set.entries.map(\.mistakeId), ["6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"])
    XCTAssertEqual(
      set.unplayableMistakeIds,
      [
        "8b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "9b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
        "ab4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
      ])
  }

  /// A day block's finish names the mistakes its run left out, whether some entries played or none
  /// did, so the block ends; a run outside a block names none.
  @MainActor
  func testADayBlocksFinishNamesTheMistakesItsRunLeftOut() async throws {
    let unplayable = "8b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
    let partial = try await leftOutPractice([
      try practiceEntry("6b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b"),
      try practiceEntry(unplayable, kind: "hook", content: futureHook),
    ])
    let none = try await leftOutPractice([
      try practiceEntry(unplayable, kind: "hook", content: futureHook)
    ])
    let block = MistakePracticeScope.block("1b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b")
    let transport = StudyRecordingTransport()
    let api = PracticeAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))

    _ = try? await api.finishMistakePractice(
      token: "token",
      run: .init(roundId: partial.roundId, answerIds: ["a1"], scope: block, goalId: "g1"),
      unplayableMistakeIds: partial.unplayableMistakeIds)
    _ = try? await api.finishMistakePractice(
      token: "token", run: .init(roundId: none.roundId, answerIds: [], scope: block, goalId: "g1"),
      unplayableMistakeIds: none.unplayableMistakeIds)
    _ = try? await api.finishMistakePractice(
      token: "token",
      run: .init(roundId: partial.roundId, answerIds: ["a1"], scope: .notebook, goalId: "g1"),
      unplayableMistakeIds: partial.unplayableMistakeIds)

    let sent = transport.sent.value.map(\.json)
    XCTAssertEqual(sent.count, 3)
    XCTAssertEqual(sent[0]["answerIds"] as? [String], ["a1"])
    XCTAssertEqual(sent[0]["unplayableMistakeIds"] as? [String], [unplayable])
    XCTAssertEqual(sent[0]["blockId"] as? String, block.blockId)
    XCTAssertEqual(sent[1]["answerIds"] as? [String], [])
    XCTAssertEqual(sent[1]["unplayableMistakeIds"] as? [String], [unplayable])
    XCTAssertNil(sent[2]["unplayableMistakeIds"])
  }

  private var futureCanvas: [String: Any] {
    [
      "template": "futureCanvas", "prompt": "Run it",
      "check": ["kind": "interaction", "explanation": "Output"],
      "fields": ["cells": [1, 2, 3]],
    ]
  }

  private var futureHook: [String: Any] { ["variant": "poll", "text": "Which do you use most?"] }

  /// The shared lesson-screen entry, as another mistake on another kind of screen.
  private func practiceEntry(
    _ mistakeId: String, kind: String? = nil, content: [String: Any]? = nil
  ) throws -> [String: Any] {
    let url = testSourceURL().deletingLastPathComponent()
      .appendingPathComponent(
        "../../android/core/runtime/src/testFixtures/resources/fixtures/mistake-practice-lesson-entry.json"
      )
    var entry = try XCTUnwrap(
      try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
    var lesson = entry["lesson"] as? [String: Any] ?? [:]
    var step = lesson["step"] as? [String: Any] ?? [:]
    step["kind"] = kind ?? step["kind"]
    step["content"] = content ?? step["content"]
    lesson["step"] = step
    entry["lesson"] = lesson
    entry["mistakeId"] = mistakeId
    return entry
  }

  /// The practice read from a response of these entries, without what this build can't play.
  @MainActor
  private func leftOutPractice(_ entries: [[String: Any]]) async throws -> MistakePracticeSet {
    let practice: [String: Any] = [
      "roundId": UUID().uuidString, "progress": [], "practice": entries,
      "trueFalseLabels": "trueFalse",
    ]
    var transport = StudyRecordingTransport()
    transport.responses = [
      (.ok, String(decoding: try JSONSerialization.data(withJSONObject: practice), as: UTF8.self))
    ]
    let api = PracticeAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))

    return try await api.mistakePractice(token: "token", goalId: nil, scope: .notebook)
      .leavingOut(ActivityRendererRegistry.app.isUnplayable)
  }

  func testAStartSaysWhyItsStopIsntOpen() async throws {
    let limit =
      #"{"error":{"code":"USAGE_LIMIT_REACHED","message":"","details":{"limit":{"period":"day","tier":"free"}}}}"#
    let answers: [(HTTPResponse.Status, String, StopStart)] = [
      (
        .accepted, #"{"generationId":"r1","kind":"questions","status":"preparing"}"#,
        .waiting(.writing(.questions, run: "r1"))
      ),
      (
        .accepted, #"{"generationId":null,"kind":"mock","status":"preparing"}"#,
        .waiting(.writing(.mock, run: nil))
      ),
      (402, limit, .waiting(.refused(.limitReached(tier: .free, period: .day)))),
      (402, #"{"error":{"code":"PLUS_REQUIRED","message":""}}"#, .plusRequired),
      (
        .forbidden, #"{"error":{"code":"SIGN_UP_REQUIRED","message":""}}"#,
        .waiting(.refused(.limitReached(tier: .guest, period: .day)))
      ),
      (.conflict, #"{"error":{"code":"EXAM_CHOICE_REQUIRED","message":""}}"#, .needsChoice),
      (.conflict, #"{"error":{"code":"LESSON_SET_ASIDE","message":""}}"#, .waiting(.setAside)),
    ]

    for (status, body, expected) in answers {
      let api = StudyAPI(
        clients: APIClientFactory(
          baseURL: Self.baseURL, transport: StudyRecordingTransport(responses: [(status, body)])))
      let start = try await api.startStop(
        token: "token", request: Self.stop, afterWriting: false)

      XCTAssertEqual(start, expected, body)
    }
  }

  /// As on main: a run that wrote too little leaves nothing to start with, so the same press asks
  /// for another.
  func testAStartAfterARunThatWroteTooLittleAsksForAnother() async throws {
    let transport = StudyRecordingTransport(responses: [
      (.conflict, #"{"error":{"code":"QUESTIONS_NEEDED","message":""}}"#),
      (.accepted, #"{"generationId":"r2","kind":"questions","status":"preparing"}"#),
    ])
    let api = StudyAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))

    let start = try await api.startStop(token: "token", request: Self.stop, afterWriting: true)

    XCTAssertEqual(start, .waiting(.writing(.questions, run: "r2")))
    XCTAssertEqual(
      transport.sent.value.map { $0.json["afterWriting"] as? Bool }, [true, nil])
  }

  func testACallsPracticeStartsWithThePracticeKeyCoreSent() async throws {
    let generated = try JSONDecoder().decode(
      [String: Components.Schemas.GoalNext].self, from: StudyFixtures.data("goal-next"))
    let next = try XCTUnwrap(GoalNext(XCTUnwrap(generated["call-closes-the-unit"])).open)
    let call = try XCTUnwrap(next.stops.first { $0.kind == .call })
    let practice = try XCTUnwrap(next.startableStop(call.practiceKey))
    let transport = StudyRecordingTransport()
    let api = StudyAPI(clients: APIClientFactory(baseURL: Self.baseURL, transport: transport))

    _ = try? await api.startStop(
      token: "token", request: StopPlace(practice, goalID: Self.stop.goalID), afterWriting: false)

    XCTAssertEqual(practice.kind, .practice)
    XCTAssertEqual(
      transport.sent.value.first?.json["stopKey"] as? String,
      "practice:lesson:2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f510b")
  }

  func testAFinishedBlockSaysWhatComesNextWithoutTheOldDaysFields() throws {
    var finished = try XCTUnwrap(
      (JSONSerialization.jsonObject(with: StudyFixtures.data("completion-stories"))
        as? [String: Any])?["block-done"] as? [String: Any])
    finished["goalNext"] = try XCTUnwrap(
      (JSONSerialization.jsonObject(with: StudyFixtures.data("goal-next")) as? [String: Any])?[
        "first-block"])
    for field in ["fullMeal", "sessionBar", "dayProgress", "blocks", "minutes", "next"] {
      finished[field] = nil
    }

    let moment = try JSONDecoder().decode(
      BlockMoment.self, from: JSONSerialization.data(withJSONObject: finished))

    XCTAssertEqual(moment.goalNext, try StudyFixtures.next("first-block"))
    XCTAssertTrue(ToldStory(moment).beats.contains { $0.screen == "block" })
  }

  private static let stop = StopPlace(
    goalID: "56adb511-8f30-426f-b358-fb4a556aaeb1", stopKey: "lesson:l1")

  private static func formValue(_ name: String, in body: Data) -> String? {
    let part = String(decoding: body, as: UTF8.self)
      .components(separatedBy: "name=\"\(name)\"").dropFirst().first
    let value = part?.components(separatedBy: "\r\n\r\n").dropFirst().first
    return value?.components(separatedBy: "\r\n").first
  }

  private static let baseURL = URL(string: "https://api.zoonk.test")!
}

private struct StudyRecordingTransport: ClientTransport {
  struct Sent {
    var body: Data
    var contentLength: Int?

    var json: NSDictionary {
      (try? JSONSerialization.jsonObject(with: body) as? NSDictionary) ?? [:]
    }
  }

  let sent = StudyRecorded()
  var responses: [(HTTPResponse.Status, String)] = []

  func send(
    _ request: HTTPRequest,
    body: HTTPBody?,
    baseURL: URL,
    operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    var data = Data()
    if let body {
      data = try await Data(collecting: body, upTo: 100_000)
    }

    let index = sent.append(
      Sent(body: data, contentLength: request.headerFields[.contentLength].flatMap { Int($0) }))

    guard index < responses.count else {
      return (HTTPResponse(status: .internalServerError), nil)
    }

    let (status, json) = responses[index]
    return (
      HTTPResponse(status: status, headerFields: [.contentType: "application/json"]), HTTPBody(json)
    )
  }
}

private final class StudyRecorded: @unchecked Sendable {
  private let lock = NSLock()
  private var items: [StudyRecordingTransport.Sent] = []

  var value: [StudyRecordingTransport.Sent] {
    lock.withLock { items }
  }

  @discardableResult
  func append(_ item: StudyRecordingTransport.Sent) -> Int {
    lock.withLock {
      items.append(item)
      return items.count - 1
    }
  }
}
