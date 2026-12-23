import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// A test asks a question of a type added after this build. Read as nothing more to ask, it would
/// finish on the answers so far and place the learner by them, so it says so instead.
@MainActor
final class TestUpdateTests: XCTestCase {
  private let goalID = "00000000-0000-4000-8000-0000000000a1"

  func testACourseTestStopsAtAQuestionItCantAsk() async throws {
    try await expectUpdate(asked: "Which fraction is smaller?") {
      PlacementTestFlow(goalID: goalID, subject: "Math") {}
    }
  }

  func testALevelTestStopsAtAQuestionItCantAsk() async throws {
    try await expectUpdate(asked: "What does Ana want?") {
      LevelTestFlow(goalID: goalID, targetLanguage: "es", testOutLevel: nil) {}
    }
  }

  func testAPracticeQuestionAboutAChartItCantDrawIsntAsked() {
    let question = #"""
      {"itemId":"1","format":"multipleChoice","options":["1","2"],"question":"Which bar is tallest?",
       "select":1,"visual":{"kind":"hologram","title":"Sales"}}
      """#

    XCTAssertThrowsError(
      try JSONDecoder().decode(PracticeQuestion.self, from: Data(question.utf8))
    ) { XCTAssert($0 is UnsupportedAPIEnum) }
  }

  private func expectUpdate(asked: String, @ViewBuilder flow: () -> some View) async throws {
    try await readsWhatVoiceOverReads()
    let server = NewQuestionServer(goalID: goalID)
    let dependencies = AppDependencies(
      clients: APIClientFactory(baseURL: URL(string: "https://api.zoonk.test")!, transport: server),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live())
    let window = try show(
      NavigationStack { flow().appDependencies(dependencies) }
        .environment(AppRouter())
        .zoonkStyles())

    try await waitForTestCondition("The question didn't show: \(spoken(in: window))") {
      spoken(in: window).contains { $0.contains(asked) }
    }
    try await activate("I don’t know yet", in: window)
    try await waitForTestCondition("Nothing said it can't: \(spoken(in: window))") {
      spoken(in: window).contains("Your version of the app can’t show this yet")
    }

    let requests = await server.requests
    XCTAssertEqual(requests.filter { $0.contains("finish") || $0.contains("complete") }, [])
    XCTAssertEqual(requests.filter { $0.lowercased().contains("answer") }.count, 1)
  }
}

/// Asks one question it knows, then one of a new type.
private actor NewQuestionServer: ClientTransport {
  let goalID: String
  private(set) var requests: [String] = []

  init(goalID: String) { self.goalID = goalID }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    requests.append(operationID)
    let payload: String

    switch operationID {
    case "getGoalPlacement": payload = placement(answered: 1, format: "multipleChoice")
    case "createPlacementAnswer":
      payload = #"{"isCorrect":false,"placement":\#(placement(answered: 2, format: "hologram"))}"#
    case "getLanguageLevelTest": payload = levelTest(answered: 1, kind: "question")
    case "answerLanguageLevelTest": payload = levelTest(answered: 2, kind: "hologram")
    default: return (HTTPResponse(status: .notFound), nil)
    }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(payload)
    )
  }

  private func placement(answered: Int, format: String) -> String {
    #"""
    {"answered":\#(answered),"areas":[],"complete":false,"knownSkillIds":[],"needsItems":[],"started":true,"trueFalseLabels":"trueFalse","focusTest":null,"result":null,"status":"asking",
     "next":{"context":null,"image":null,"itemId":"\#(goalID)","skillId":"\#(goalID)","visual":null,"format":"\#(format)","options":["1/2","1/3"],"question":"Which fraction is smaller?","select":1},
     "attempt":{"answered":\#(answered),"chapter":"Fractions","estimatedMinutes":4,"id":"\#(goalID)","length":"quick","part":1,"partComplete":false,"questions":8}}
    """#
  }

  private func levelTest(answered: Int, kind: String) -> String {
    #"""
    {"status":"ready","attemptId":"\#(goalID)","result":null,"startedAt":null,"answered":\#(answered),"canStop":false,"lastCorrect":null,"showAlphabetNote":false,"targetLanguage":"es","total":12,"estimatedMinutes":6,"levels":[],
     "next":{"kind":"\#(kind)","question":{"id":"q\#(answered)","level":"A2","options":["Bread","Milk"],"passage":"Ana va a la tienda por pan.","question":"What does Ana want?","skill":"reading","audio":null,"audioPending":false}}}
    """#
  }
}
