import HTTPTypes
import OpenAPIRuntime
import XCTest

@testable import Zoonk

/// The plan's test row and a test's result read through the generated client, whose dates arrive
/// as `Date`s rather than the API's text.
final class PlacementTestContractTests: XCTestCase {
  private let finishedAt = Date(timeIntervalSince1970: 1_795_278_219)

  func testALearnCoursesLastResultReadsWhereTheLearnerStarts() throws {
    let test = try planTest(
      #"""
      {"attempt":null,"estimatedMinutes":4,"kind":"learn","offer":null,"state":"result",
       "result":{"attemptId":"c367d72f-4d87-408a-ba10-6bbcddca31ba",
                 "finishedAt":"2026-11-21T16:23:39Z","lessonsSkipped":4,
                 "course":{"done":1,"lessons":9,"skipped":4},"stage":1,
                 "nextLesson":{"id":"c367d72f-4d87-408a-ba10-6bbcddca31ba",
                               "title":"News, results and expectations","estimatedMinutes":5,
                               "chapter":"Why prices move"}}}
      """#)

    let result = try XCTUnwrap(test.result)
    XCTAssertEqual(result.lessonsSkipped, 4)
    XCTAssertEqual(result.finishedAt, finishedAt)
    XCTAssertEqual(PlacementTestEnd(read: result).startName, "Why prices move")
    XCTAssertEqual(result.course, PlacementCourse(done: 1, lessons: 9, skipped: 4))
    XCTAssertEqual(
      PlacementTestCopy.rowEnd(test), "Result", "The plan's row opens what the last test found")
  }

  func testThePlanKeepsTheGoalAndSkillChangesSeparateFromLessonProgress() throws {
    let standing = try read(
      #"""
      {"goal":{"id":"c367d72f-4d87-408a-ba10-6bbcddca31ba","displayName":"English",
               "title":"English","targetDate":null,"targetLanguage":"en"},
       "level":{"label":"A1","target":"B1+"},"target":{"label":"B1+","score":2.5},
       "levels":[{"skill":"reading","label":"A2+","score":1.5,"startLabel":"A2","trend":"up"},
                 {"skill":"listening","label":"B1","score":2,"startLabel":"A2","trend":"up"},
                 {"skill":"writing","label":"A2","score":1,"startLabel":"A2+","trend":"down"}],
       "canDo":[{"text":"Ask the price","done":true,"unitTitle":"Shopping"}],"speaking":null,"speakingMock":"ielts","speakingMockPaused":false}
      """#, as: Components.Schemas.LanguageProgress.self, then: LanguageStanding.self)

    XCTAssertEqual(standing.canDo.first?.text, "Ask the price")
    XCTAssertEqual(standing.speakingMock, .ielts)
    XCTAssertEqual(standing.level?.label, "A1")
    XCTAssertEqual(standing.target?.score, 2.5)
    XCTAssertEqual(standing.levels.map(\.trend), ["up", "up", "down"])
  }

  func testALanguageFinishAndItsPlanReadWithAndWithoutALessonUpNext() throws {
    for nextLesson in [
      #","nextLesson":{"id":"c367d72f-4d87-408a-ba10-6bbcddca31ba","title":"There is, there are"}"#,
      "",
    ] {
      let resultJSON = #"""
        {"attemptId":"c367d72f-4d87-408a-ba10-6bbcddca31ba","changeId":null,"end":"audio_deferred",
         "finishedAt":"2026-11-21T16:23:39Z","lessonsSkipped":0,"levelsSkipped":[],
         "ranges":{"reading":{"high":"B1","low":"A1"}}\#(nextLesson)}
        """#
      let finish = try read(
        #"{"levels":[],"result":\#(resultJSON)}"#,
        as: Components.Schemas.LanguageLevelTestResult.self, then: LanguageFinish.self)
      let plan = try planTest(
        #"""
        {"attempt":null,"estimatedMinutes":6,"kind":"language","nextTestOutLevel":"B2",
         "state":"result","result":\#(resultJSON)}
        """#)

      for result in [finish.result, plan.languageResult] {
        XCTAssertEqual(result?.ranges?["reading"], LevelRange(high: "B1", low: "A1"))
        XCTAssertEqual(
          result?.nextLesson?.title, nextLesson.isEmpty ? nil : "There is, there are",
          "A result with no lesson up next draws no row")
      }
    }
  }

  func testALevelTestWhoseQuestionsAreBeingWrittenReads() throws {
    let test = try read(
      #"""
      {"status":"preparing","expectedSeconds":90,"showAlphabetNote":false,
       "startedAt":"2026-11-21T16:23:39Z","attemptId":"c367d72f-4d87-408a-ba10-6bbcddca31ba",
       "estimatedMinutes":6,"total":12}
      """#, as: Components.Schemas.LanguageLevelTest.self, then: LevelTest.self)

    XCTAssertEqual(test.status, .preparing)
    XCTAssertEqual(test.startedAt, finishedAt)
    XCTAssertEqual(test.total, 12, "The ceiling is told before the first question")
    XCTAssertEqual(test.estimatedMinutes, 6)
  }

  func testAnOnboardingTestStepReadsItsModeAndItsOffer() throws {
    let step = try read(
      #"""
      {"mode":"offer","test":{"kind":"course","offer":{"estimatedMinutes":4,"questions":8}}}
      """#, as: Components.Schemas.OnboardingPlacement.self, then: OnboardingTestStep.self)

    XCTAssertEqual(step.mode, .offer)
    XCTAssertEqual(step.kind, .course)
    let card = TestCopy.courseCard(try XCTUnwrap(step.courseOffer))
    XCTAssertEqual(card.line, "Up to 8 questions")
    XCTAssertEqual(card.minutes, 4)

    let direct = try read(
      #"{"mode":"direct","test":{"kind":"language"}}"#,
      as: Components.Schemas.OnboardingPlacement.self, then: OnboardingTestStep.self)
    XCTAssertEqual(direct.mode, .direct)
    XCTAssertNil(direct.courseOffer)
  }

  func testAFinishedLevelTestOutReadsItsResult() throws {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    let testOut = try TestOutSitting(
      decoder.decode(
        Components.Schemas.TestOut.self,
        from: Data(
          #"""
          {"answered":4,"celebration":null,"chapterId":null,"chapterTitle":null,
           "generationId":null,"id":"c367d72f-4d87-408a-ba10-6bbcddca31ba","lessonsAhead":0,
           "level":"B2","questions":[],"targetLanguage":"es","total":4,
           "trueFalseLabels":"trueFalse",
           "result":{"answered":4,"changeId":"c367d72f-4d87-408a-ba10-6bbcddca31ba","correct":4,
                     "lessonsSkipped":6,"passed":true,"total":4,"undone":false,"week":null}}
          """#.utf8)))

    XCTAssertEqual(testOut.sitting.level?.rawValue, "B2")
    XCTAssertEqual(testOut.sitting.result?.value1.changeId, "c367d72f-4d87-408a-ba10-6bbcddca31ba")
    XCTAssertEqual(testOut.sitting.result?.value1.lessonsSkipped, 6)
  }

  func testAChapterTestOutReadsAQuestionOfEachFormat() throws {
    let testOut = try TestOutSitting(
      JSONDecoder().decode(
        Components.Schemas.TestOut.self,
        from: Data(
          #"""
          {"answered":0,"celebration":null,"chapterId":"c367d72f-4d87-408a-ba10-6bbcddca31ba",
           "chapterTitle":"Sound","generationId":null,"id":"c367d72f-4d87-408a-ba10-6bbcddca31bb",
           "lessonsAhead":4,"level":null,"result":null,"targetLanguage":null,"total":4,
           "trueFalseLabels":"trueFalse","onboardingMissions":null,
           "questions":[
            {"context":null,"image":null,"itemId":"c367d72f-4d87-408a-ba10-6bbcddca31bc",
             "skillId":"c367d72f-4d87-408a-ba10-6bbcddca31b0","visual":null,
             "format":"multipleChoice","options":["Pitch","Volume"],
             "question":"What does frequency set?","select":1,"set":null},
            {"context":null,"image":null,"itemId":"c367d72f-4d87-408a-ba10-6bbcddca31bd",
             "skillId":"c367d72f-4d87-408a-ba10-6bbcddca31b0","visual":null,"format":"trueFalse",
             "options":null,"question":"Sound travels in a vacuum.","set":null},
            {"context":null,"image":null,"itemId":"c367d72f-4d87-408a-ba10-6bbcddca31be",
             "skillId":"c367d72f-4d87-408a-ba10-6bbcddca31b0","visual":null,"format":"matchPairs",
             "key":null,"left":["Kazoo","Tuning fork"],"options":null,
             "question":"Match each to its sound.","right":["Buzz","Pure tone"],"set":null},
            {"context":null,"image":null,"itemId":"c367d72f-4d87-408a-ba10-6bbcddca31bf",
             "skillId":"c367d72f-4d87-408a-ba10-6bbcddca31b0","visual":null,"format":"order",
             "options":["Pluck","Vibrate","Hear"],"question":"Put them in order.","set":null}]}
          """#.utf8)))

    XCTAssertEqual(
      testOut.questions.map(\.format), [.multipleChoice, .trueFalse, .matchPairs, .order])
  }

  @MainActor
  func testCantListenNowSendsItsDeferralWithTheAnswer() async throws {
    let server = LevelTestAnswerServer()
    let dependencies = AppDependencies(
      clients: APIClientFactory(baseURL: URL(string: "https://api.zoonk.test")!, transport: server),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live())

    let test = try await dependencies.onboardingStore.answerLevelTest(
      goalID: "00000000-0000-4000-8000-0000000000a1", questionID: "listening-1",
      answerIndex: nil, skipped: false, audioDeferred: true, duration: .seconds(2),
      attemptID: "c367d72f-4d87-408a-ba10-6bbcddca31ba")

    let body = await server.body
    let sent = try XCTUnwrap(try JSONSerialization.jsonObject(with: body) as? [String: Any])
    XCTAssertEqual(sent["audioDeferred"] as? Bool, true)
    XCTAssertEqual(sent["questionId"] as? String, "listening-1")
    XCTAssertNil(
      LanguageTestPhase(test, attemptID: "c367d72f-4d87-408a-ba10-6bbcddca31ba"),
      "The test asks nothing more, so it goes to its result")
  }

  @MainActor
  func testAStopSendsTheAnswersTheLearnerSawSoAnOlderPositionIsRefused() async throws {
    let server = FinishRefusingServer()
    let dependencies = AppDependencies(
      clients: APIClientFactory(baseURL: URL(string: "https://api.zoonk.test")!, transport: server),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live())
    let attempt = PlacementAttempt(
      answered: 3, chapter: nil, estimatedMinutes: 4, id: "c367d72f-4d87-408a-ba10-6bbcddca31ba",
      questions: 8)

    let outcome = try await dependencies.onboardingStore.finishPlacementTest(
      goalID: "00000000-0000-4000-8000-0000000000a1", attempt: attempt, stoppedAt: 3)

    let body = await server.body
    let sent = try XCTUnwrap(try JSONSerialization.jsonObject(with: body) as? [String: Any])
    XCTAssertEqual(sent["answered"] as? Int, 3)
    XCTAssertEqual(sent["attemptId"] as? String, attempt.id)
    guard case .stale = outcome else {
      return XCTFail("A refused stop reads the test again")
    }
  }

  private func planTest(_ json: String) throws -> PlanPlacementTest {
    try read(json, as: Components.Schemas.PlanPlacementTest.self, then: PlanPlacementTest.self)
  }

  private func read<Generated: Codable, Model: Decodable>(
    _ json: String, as generated: Generated.Type, then model: Model.Type
  ) throws -> Model {
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601

    return try PracticeJSON.recode(
      try decoder.decode(generated, from: Data(json.utf8)), as: model)
  }
}

/// Answers a level test answer with a test that asks nothing more, keeping the body it was sent.
private actor LevelTestAnswerServer: ClientTransport {
  private(set) var body = Data()

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "answerLanguageLevelTest" else {
      return (HTTPResponse(status: .notFound), nil)
    }

    if let body {
      self.body = try await Data(collecting: body, upTo: 1 << 20)
    }

    var response = HTTPResponse(status: .ok)
    response.headerFields[.contentType] = "application/json"
    return (
      response,
      HTTPBody(
        #"{"status":"ready","answered":6,"canStop":false,"lastCorrect":null,"levels":[],"next":{"kind":"done"},"showAlphabetNote":false,"targetLanguage":"es","total":12,"estimatedMinutes":6,"attemptId":"c367d72f-4d87-408a-ba10-6bbcddca31ba"}"#
      )
    )
  }
}

/// Refuses a finish, as core does for a position another device moved past, keeping its body.
private actor FinishRefusingServer: ClientTransport {
  private(set) var body = Data()

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "completeGoalPlacement" else {
      return (HTTPResponse(status: .notFound), nil)
    }

    if let body {
      self.body = try await Data(collecting: body, upTo: 1 << 20)
    }

    var response = HTTPResponse(status: .conflict)
    response.headerFields[.contentType] = "application/json"
    return (response, HTTPBody(#"{"error":{"code":"CONFLICT","message":"Conflict"}}"#))
  }
}

/// The language test's finish as `OnboardingAPI.finishLanguageTest` reads it.
private struct LanguageFinish: Decodable {
  let result: PlacementTestResult?
}
