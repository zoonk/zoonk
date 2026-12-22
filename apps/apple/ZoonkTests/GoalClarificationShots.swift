import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import Synchronization
import XCTest

@testable import Zoonk

/// Review pictures of a goal clarified before it's planned, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/GoalClarificationShots`.
/// The start flow on a draft that asks what it's for, through its own pages: the question, Something
/// else open, the next question, Back to the first with its answer, the card and its For picker. The
/// server is a fixture, so nothing is read by a model.
@MainActor
final class GoalClarificationShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try await readsWhatVoiceOverReads()

    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: ClarificationServer()),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()

    let window = try show(
      GoalStartScreen(draftID: ClarificationServer.first)
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles()
        .preferredColorScheme(.light)
        .measuresWindow())
    window.overrideUserInterfaceStyle = .light
    try await waitForLayout(in: window)

    func shot(_ name: String) async throws {
      try await Task.sleep(for: .seconds(1))
      try picture(of: window).write(to: folder.appending(path: "\(name).png"))
      try spoken(in: window).joined(separator: "\n")
        .write(to: folder.appending(path: "\(name).txt"), atomically: true, encoding: .utf8)
    }

    try await waitForTestCondition("The question never showed") {
      self.spoken(in: window).contains(ClarificationServer.firstQuestion)
    }
    try await shot("question")

    try await activate(where: { $0.hasPrefix("Something else") }, in: window)
    try await Task.sleep(for: .milliseconds(600))
    type("Joining their support team next month", in: window)
    try await shot("something-else")

    try await activate(where: { $0.hasPrefix("A job interview at Stripe") }, in: window)
    try await activate("Continue", in: window)
    try await waitForTestCondition("The next question never showed") {
      self.spoken(in: window).contains(ClarificationServer.secondQuestion)
    }
    try await shot("second-question")

    // The system's Back, as its tap does: VoiceOver can't activate the bar's own button here.
    navigationController(in: window.rootViewController)?.popViewController(animated: true)
    try await waitForTestCondition("Back never opened the first question") {
      self.spoken(in: window).contains(ClarificationServer.firstQuestion)
    }
    try await shot("back-to-first")

    try await activate("Continue", in: window)
    try await waitForTestCondition("The same answer never went on to the next question") {
      self.spoken(in: window).contains(ClarificationServer.secondQuestion)
    }
    // The pushed page takes a tap once its slide ends.
    try await Task.sleep(for: .seconds(1))
    try await activate(where: { $0.hasPrefix("Talking with upset customers") }, in: window)
    try await activate("Continue", in: window)
    try await waitForTestCondition("The card never showed") {
      self.spoken(in: window).contains { $0.contains("Here’s what we understood") }
    }
    try await shot("card")

    try await activate(where: { $0.hasPrefix("For, ") }, in: window)
    try await waitForTestCondition("The For picker never opened") {
      self.spoken(in: window).contains { $0.hasPrefix("Teach others") }
    }
    try await shot("for-picker")
  }

  /// A question with no choices, answered with Return; Back while the next question is read, kept
  /// and then changed; then the card's words read again unchanged and changed.
  func testWritesFreeAnswerPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try await readsWhatVoiceOverReads()

    let server = FreeAnswerServer()
    let dependencies = AppDependencies(
      clients: APIClientFactory(baseURL: URL(string: "https://api.zoonk.test")!, transport: server),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()

    let window = try show(
      GoalStartScreen(draftID: FreeAnswerServer.asking)
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles()
        .preferredColorScheme(.light)
        .measuresWindow())
    window.overrideUserInterfaceStyle = .light
    try await waitForLayout(in: window)
    let question = FreeAnswerServer.question

    func shot(_ name: String) async throws {
      try await Task.sleep(for: .seconds(1))
      try picture(of: window).write(to: folder.appending(path: "\(name).png"))
      try spoken(in: window).joined(separator: "\n")
        .write(to: folder.appending(path: "\(name).txt"), atomically: true, encoding: .utf8)
    }

    func back() {
      navigationController(in: window.rootViewController)?.popViewController(animated: true)
    }

    try await waitForTestCondition("The free answer never took the keyboard") {
      self.answerField(in: window)?.isFirstResponder == true
    }
    try await shot("free-answer")

    type("Nurse", in: window)
    try await Task.sleep(for: .milliseconds(300))
    let field = try XCTUnwrap(answerField(in: window))
    // The keyboard's Return asks the field's delegate before it starts a line.
    if field.delegate?.textView?(
      field, shouldChangeTextIn: field.selectedRange, replacementText: "\n")
      != false
    {
      field.insertText("\n")
    }
    try await waitForTestCondition("Return never sent the answer") { server.answers == ["Nurse"] }
    try await waitForTestCondition("The next question's wait never showed") {
      !self.spoken(in: window).contains(question)
    }
    try await shot("reading-next")

    back()
    try await waitForTestCondition("Back never opened the question just answered") {
      self.answerField(in: window)?.text == "Nurse"
    }
    try await shot("back-while-reading")

    try await activate("Continue", in: window)
    try await waitForTestCondition("The same answer never went back to the wait") {
      !self.spoken(in: window).contains(question)
    }
    XCTAssertEqual(server.answers, ["Nurse"])

    back()
    try await waitForTestCondition("Back never opened the question again") {
      self.answerField(in: window)?.text == "Nurse"
    }
    type(" in the ICU", in: window)
    try await activate("Continue", in: window)
    try await waitForTestCondition("The changed answer never reached the card") {
      self.spoken(in: window).contains { $0.contains("Here’s what we understood") }
    }
    XCTAssertEqual(server.answers, ["Nurse", "Nurse in the ICU"])
    try await shot("card")

    // Opened from the goal's choice, the card's words are already open to change.
    try await activate("Read it again", in: window)
    try await Task.sleep(for: .seconds(1))
    XCTAssertEqual(server.rewrites, [])
    try await shot("same-words")

    try await activate("Fix something", in: window)
    var opened: UITextView?
    try await waitForTestCondition("The words never opened to change") {
      opened = self.requestViews(UITextView.self, in: window).first {
        $0.text == FreeAnswerServer.prompt
      }
      return opened != nil
    }
    let words = try XCTUnwrap(opened)
    // The box fills itself with the words as it opens; typing waits for that, as a person's does.
    try await Task.sleep(for: .milliseconds(600))
    words.becomeFirstResponder()
    words.insertText(" as a nurse")
    try await waitForTestCondition("The new words never reached the box") {
      try await Task.sleep(for: .milliseconds(300))
      return words.text == "\(FreeAnswerServer.prompt) as a nurse"
    }
    try await activate("Read it again", in: window)
    try await waitForTestCondition("The new words were never read") {
      server.rewrites == ["\(FreeAnswerServer.prompt) as a nurse"]
    }

    back()
    try await waitForTestCondition("Back from the new reading never opened the box") {
      self.spoken(in: window).contains("What do you want to learn?")
    }
    try await shot("back-after-rewrite")
  }

  /// The question's one field.
  private func answerField(in window: UIWindow) -> UITextView? {
    requestViews(UITextView.self, in: window).first
  }

  private func navigationController(in controller: UIViewController?) -> UINavigationController? {
    guard let controller else { return nil }
    if let navigation = controller as? UINavigationController { return navigation }
    return controller.children.lazy.compactMap { self.navigationController(in: $0) }.first
  }

  /// Types into the field that has the keyboard, as the keyboard does.
  private func type(_ text: String, in window: UIWindow) {
    let field: (any UIKeyInput)? =
      requestViews(UITextView.self, in: window).first { $0.isFirstResponder }
      ?? requestViews(UITextField.self, in: window).first { $0.isFirstResponder }
    field?.insertText(text)
  }

  private func picture(of window: UIWindow) throws -> Data {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    return try XCTUnwrap(image.pngData())
  }
}

/// The production case the design started from: a goal at a named company asks what it's for, then
/// what about the interview, then reads as an interview card. Each answer starts the next draft.
private struct ClarificationServer: ClientTransport {
  static let first = "00000000-0000-4000-8000-0000000000c1"
  private static let second = "00000000-0000-4000-8000-0000000000c2"
  private static let card = "00000000-0000-4000-8000-0000000000c3"

  static let firstQuestion = "What are you getting ready for?"
  static let secondQuestion = "Which part of the interview do you want to practice most?"
  private static let prompt = "help me get ready for a support engineer role at stripe"
  private static let firstChoices = [
    "A job interview at Stripe", "Starting the job there", "Learning the profession",
  ]
  private static let secondChoices = [
    "Debugging a customer’s app", "Talking with upset customers", "Writing clear answers",
  ]

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "getGoalUnderstanding":
      let id = request.path?.split(separator: "/").last.map(String.init) ?? Self.first
      return Self.json(.ok, Self.draft(id))
    case "createGoalUnderstanding":
      let sent = try await Data(collecting: body ?? HTTPBody(), upTo: 1 << 20)
      let answering = try JSONDecoder().decode(Sent.self, from: sent).answering
      let next =
        answering?.draftId == Self.second && answering?.turn == nil ? Self.card : Self.second
      var created = Self.json(.created, Self.draft(next))
      created.0.headerFields[.location] = "/v1/goal-understandings/\(next)"
      return created
    default:
      return (HTTPResponse(status: .noContent), nil)
    }
  }

  private struct Sent: Decodable {
    struct Answer: Decodable {
      let draftId: String
      let turn: Int?
    }

    let answering: Answer?
  }

  private static func json(_ status: HTTPResponse.Status, _ body: String) -> (
    HTTPResponse, HTTPBody?
  ) {
    (HTTPResponse(status: status, headerFields: [.contentType: "application/json"]), HTTPBody(body))
  }

  private static func asked(_ question: String, _ choices: [String], answer: String) -> String {
    """
    {"question":"\(question)","choices":[\(list(choices))],"answer":"\(answer)"}
    """
  }

  private static func list(_ items: [String]) -> String {
    items.map { "\"\($0)\"" }.joined(separator: ",")
  }

  private static func draft(_ id: String) -> String {
    let turns: [String]
    let understanding: String

    switch id {
    case second:
      turns = [asked(firstQuestion, firstChoices, answer: firstChoices[0])]
      understanding = """
        {"status":"unclear","question":"\(secondQuestion)","choices":[\(list(secondChoices))]}
        """
    case card:
      turns = [
        asked(firstQuestion, firstChoices, answer: firstChoices[0]),
        asked(secondQuestion, secondChoices, answer: secondChoices[1]),
      ]
      understanding = """
        {"status":"goals","goals":[{"breadth":"bounded","contentCountry":null,"countryDependent":false,\
        "cutoff":null,"examDates":[],"instrumentChoices":[],"languageAim":null,"regionChoices":[],"scriptChoices":[],\
        "subjectIsDiscipline":false,"suggested":[],"draft":{"kind":"learn","language":"en",\
        "prompt":"\(prompt)","title":"Developer support interview",\
        "displayName":"Developer support interview","details":{"purpose":"interview",\
        "institution":"Stripe","targetPosition":"Developer support engineer"}}}]}
        """
    default:
      turns = []
      understanding = """
        {"status":"unclear","question":"\(firstQuestion)","choices":[\(list(firstChoices))]}
        """
    }

    return """
      {"activeGoalsLeft":2,"clarifications":[\(turns.joined(separator: ","))],"generationId":null,\
      "goalId":null,"id":"\(id)","materialIntent":null,"materialMissing":false,"guide":null,\
      "opening":null,"prompt":"\(prompt)","sources":[],"status":"understood",\
      "timeZone":"America/Sao_Paulo","understanding":\(understanding)}
      """
  }
}

/// "Get better at work" asks what work the learner does, with no choices. The answer's next
/// question is still being read; an earlier answer changed meanwhile leads to the card.
private final class FreeAnswerServer: ClientTransport, Sendable {
  static let asking = "00000000-0000-4000-8000-0000000000d1"
  private static let reading = "00000000-0000-4000-8000-0000000000d2"
  private static let card = "00000000-0000-4000-8000-0000000000d3"
  private static let reread = "00000000-0000-4000-8000-0000000000d4"

  static let question = "What work do you do?"
  static let prompt = "get better at work"

  private let sent = Mutex<(answers: [String], rewrites: [String])>(([], []))

  var answers: [String] { sent.withLock { $0.answers } }
  var rewrites: [String] { sent.withLock { $0.rewrites } }

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    switch operationID {
    case "getGoalUnderstanding":
      let id = request.path?.split(separator: "/").last.map(String.init) ?? Self.asking
      return Self.json(.ok, draft(id))
    case "createGoalUnderstanding":
      let data = try await Data(collecting: body ?? HTTPBody(), upTo: 1 << 20)
      let input = try JSONDecoder().decode(Sent.self, from: data)
      let next: String

      if let answer = input.answering?.answer {
        sent.withLock { $0.answers.append(answer) }
        next = input.answering?.turn == nil ? Self.reading : Self.card
      } else {
        sent.withLock { $0.rewrites.append(input.goal) }
        next = Self.reread
      }

      var created = Self.json(.created, draft(next))
      created.0.headerFields[.location] = "/v1/goal-understandings/\(next)"
      return created
    default:
      return (HTTPResponse(status: .noContent), nil)
    }
  }

  private struct Sent: Decodable {
    struct Answer: Decodable {
      let answer: String
      let turn: Int?
    }

    let answering: Answer?
    let goal: String
  }

  private static func json(_ status: HTTPResponse.Status, _ body: String) -> (
    HTTPResponse, HTTPBody?
  ) {
    (HTTPResponse(status: status, headerFields: [.contentType: "application/json"]), HTTPBody(body))
  }

  private func draft(_ id: String) -> String {
    let answer = answers.last.map {
      #"{"question":"\#(Self.question)","choices":[],"answer":"\#($0)"}"#
    }
    let goal = """
      {"status":"goals","goals":[{"breadth":"bounded","contentCountry":null,"countryDependent":false,\
      "cutoff":null,"examDates":[],"instrumentChoices":[],"languageAim":null,"regionChoices":[],"scriptChoices":[],\
      "subjectIsDiscipline":false,"suggested":[],"draft":{"kind":"learn","language":"en",\
      "prompt":"\(Self.prompt)","title":"Nursing at work","displayName":"Nursing at work",\
      "details":{}}}]}
      """
    let (status, turns, understanding) =
      switch id {
      case Self.reading: ("understanding", answer, "null")
      case Self.card: ("understood", answer, goal)
      case Self.reread: ("understood", nil, goal)
      default:
        (
          "understood", nil,
          #"{"status":"unclear","question":"\#(Self.question)","choices":[]}"#
        )
      }
    let prompt = id == Self.reread ? rewrites.last ?? Self.prompt : Self.prompt

    return """
      {"activeGoalsLeft":2,"clarifications":[\(turns ?? "")],"generationId":null,\
      "goalId":null,"id":"\(id)","materialIntent":null,"materialMissing":false,"guide":null,\
      "opening":null,"prompt":"\(prompt)","sources":[],"status":"\(status)",\
      "timeZone":"America/Sao_Paulo","understanding":\(understanding)}
      """
  }
}
