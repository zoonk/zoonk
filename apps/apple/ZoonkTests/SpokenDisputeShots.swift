import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the three screens after a wrong spoken verdict, in each state of "I said it
/// right": wrong (the action), disputed (the ask) and sent, at the default and the largest text
/// size, written only on demand. A fake take grades a lesson's and a replay's answer on appear, a
/// round already under way holds Say it again's, and a fake server answers every request:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/SpokenDisputeShots`
/// on an iPhone, or `test-mac` for renders at a phone's width. With
/// `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the iPhone's pictures are also measured into the folder's
/// `measured/`, as `pnpm verify:alignment` reads a render.
@MainActor
final class SpokenDisputeShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    for size in [DynamicTypeSize.large, .accessibility5] {
      for stage in DisputeStage.allCases {
        let suffix = "\(stage.rawValue)\(size == .large ? "" : "-largest-text")"
        try await write(
          { _ in LessonPlayerScreen(lessonId: SpokenServer.lessonId) },
          recording: FakeTake.recording(practice: false, stage: stage), stage: stage,
          size: size, name: "lesson-\(suffix)", in: folder)

        try await write(
          { _ in MistakePracticeScreen() },
          recording: FakeTake.recording(practice: true, stage: stage), stage: stage,
          size: size, name: "replay-\(suffix)", in: folder)

        try await write(
          { voice in
            let round = try PronunciationRound(
              sentences: SpokenServer.sentences,
              actions: .live(voice: voice, goalId: SpokenServer.goalId))
            await round.record(VoiceRecording(audio: Data([1]), durationMs: 1_800))
            await stage.drive(round.dispute)
            return PronunciationScreen(goalId: SpokenServer.goalId, round: round)
          }, recording: .typed, stage: stage, size: size, name: "pronunciation-\(suffix)",
          in: folder)
      }
    }
  }

  private func write<Screen: View>(
    _ screen: (VoiceServices) async throws -> Screen, recording: SpokenAnswerRecording,
    stage: DisputeStage, size: DynamicTypeSize, name: String, in folder: URL
  ) async throws {
    let dependencies = AppDependencies(
      clients: APIClientFactory(
        baseURL: URL(string: "https://api.zoonk.test")!, transport: SpokenServer(stage: stage)),
      session: .preview(account: .planTestAccount), imageLoader: .live(),
      subscriptionStore: .live(), learnerSummaryAPI: OneGoalSummary(kind: .learn))
    await dependencies.learnerSummaryStore.summary.load()
    let screen = try await screen(dependencies.voice)
    let phoneWidth: CGFloat = 402
    let onMac = ProcessInfo.processInfo.isMacCatalystApp
    let window = try show(
      screen
        .environment(\.spokenAnswerRecording, recording)
        .frame(width: onMac ? phoneWidth : nil)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .environment(AppRouter())
        .appDependencies(dependencies)
        .zoonkStyles()
        .dynamicTypeSize(size)
        .preferredColorScheme(.light)
        .measuresWindow())
    window.overrideUserInterfaceStyle = .light
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(3000))

    let file = folder.appending(path: "\(name).png")
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    var bounds = window.bounds
    if onMac { bounds.size.width = phoneWidth }
    let image = UIGraphicsImageRenderer(bounds: bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)

    if !onMac { try measure(name, in: folder) }
    window.isHidden = true
  }

  private func measure(_ shot: String, in folder: URL) throws {
    guard LayoutCapture.isOn else { return }

    let measured = folder.appending(path: "measured")
    try FileManager.default.createDirectory(at: measured, withIntermediateDirectories: true)
    var capture = LayoutCaptureWriter.capture(
      scenario: shot, screen: shot, picture: measured.appending(path: "\(shot)-phone-light.png"))
    XCTAssertNil(capture["error"], "\(shot): \(capture["error"] ?? "")")

    var picture = try XCTUnwrap(capture["picture"] as? [String: Any])
    picture["build"] = capture["build"]
    capture["picture"] = picture
    try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
      .write(to: measured.appending(path: "\(shot)-phone-light.json"))
  }
}

/// Stands in for the microphone: one take, graded wrong on "bedrooms" (lesson) or "still" (replay).
private struct FakeTake: View {
  @Environment(VoiceServices.self) private var voice
  let context: SpokenAnswerContext
  let practice: Bool
  let stage: DisputeStage

  static func recording(practice: Bool, stage: DisputeStage) -> SpokenAnswerRecording {
    SpokenAnswerRecording { context in
      AnyView(FakeTake(context: context, practice: practice, stage: stage))
    }
  }

  var body: some View {
    Color.clear.frame(height: 1)
      .task {
        guard !context.isLocked, await context.waitForRun() else { return }
        context.onCheckingChanged?(true)

        if practice {
          let feedback = try? JSONDecoder().decode(
            Components.Schemas.MistakePracticeFeedback.self, from: Data(SpokenServer.feedback.utf8))
          if let feedback { context.onPracticeGraded?(feedback) }
        }

        var verdict = practice ? SpokenServer.replayVerdict : SpokenServer.lessonVerdict
        let dispute = voice.spokenTakeDispute(id: SpokenServer.takeId, audio: Data([1]))
        verdict.attemptId = SpokenServer.takeId
        verdict.dispute = dispute
        context.onGraded(verdict)
        context.onCheckingChanged?(false)
        await stage.drive(dispute)
      }
  }
}

private struct SpokenServer: ClientTransport {
  static let lessonId = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b"
  static let goalId = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a40"
  static let lessonTarget = "There are two bedrooms and a small balcony."
  static let replayTarget = "Is the apartment still available?"
  static let takeId = "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a99"

  /// How the server answers "I said it right": disputed, already counted, or not at all.
  var stage = DisputeStage.wrong

  static func verdict(
    target: String, wrong: String, heard: String, respelling: String, tip: String,
    explanation: String?
  ) -> SpokenAnswerVerdict {
    let words = target.split(separator: " ").map { word in
      SpokenHeard.Word(
        text: String(word), status: word == wrong ? .different : .correct,
        heard: word == wrong ? heard : nil)
    }

    return SpokenAnswerVerdict(
      isCorrect: false, score: Double(words.count - 1) / Double(words.count),
      transcript: target.replacingOccurrences(of: wrong, with: heard), feedback: explanation,
      heard: SpokenHeard(
        words: words,
        wordsToPractice: [
          .init(text: wrong, audioUrl: nil, respelling: respelling, tip: tip)
        ]))
  }

  static let lessonVerdict = verdict(
    target: lessonTarget, wrong: "bedrooms", heard: "bad rooms", respelling: "BÉD-rums",
    tip: "O e de *bed* é fechado, como em “bebê”. Aberto, vira *bad*.",
    explanation: "Ouvimos “bad rooms” no lugar de “bedrooms”. O e de *bed* é curto e fechado.")

  static let replayVerdict = verdict(
    target: replayTarget, wrong: "still", heard: "steel", respelling: "STIL",
    tip: "O i é curto e rápido, como em “til”. Se esticar, vira *steel*, aço.", explanation: nil)

  static let feedback = #"""
    {"answerId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a99", "correctAnswer": null, "explanation": null,
     "fixed": false, "fixedMistakeIds": [], "isCorrect": false,
     "lessonResult": {"checked": true, "correctAnswer": "Is the apartment still available?",
       "corrections": [], "expected": null, "feedback": null, "isCorrect": false,
       "keyPoints": null, "savedMistake": true, "score": 0.8, "spelling": null},
     "mistakeStatus": "open", "reached": {"energy": null, "level": null},
     "requiresLaterDay": false, "trap": null, "workedSteps": []}
    """#

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    let json: String
    var status = HTTPResponse.Status.ok

    switch operationID {
    case "getLibraryLesson": json = Self.lesson
    case "createLibraryLessonStart":
      status = .created
      json =
        #"{"answers": [], "hyperdrive": {"knownStepIds": [], "streak": 0}, "optionalStepIds": [], "replay": false, "saved": false, "sessionId": null, "runId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a77", "startedAt": "2026-12-05T09:00:00.000Z"}"#
    case "getCurrentUserMistakePractice": json = Self.practice
    case "listPronunciationReviews": json = Self.reviews
    case "answerPronunciationReview": json = Self.pronunciationGrade
    case "disputeSpokenTake":
      switch stage {
      case .failed: throw APIError.network
      case .counted: json = #"{"status": "counted", "recording": "notWanted"}"#
      case .wrong, .disputed, .sent: json = #"{"status": "disputed", "recording": "wanted"}"#
      }
    case "shareSpokenTakeRecording": json = #"{"status": "stored"}"#
    default: throw APIError.network
    }

    return (
      HTTPResponse(status: status, headerFields: [.contentType: "application/json"]),
      HTTPBody(json)
    )
  }

  private static let lesson = #"""
    {"status": "ready", "goalConnection": null, "tutorSuggestions": [], "lesson": {
      "readingScript": null, "scriptChoices": [],
      "id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5b", "title": "Visitar um apartamento",
      "description": "", "language": "pt", "canDo": null, "chapter": null,
      "level": "beginner", "skills": [], "summary": null, "targetLanguage": "en",
      "readingScript": null, "scriptChoices": [], "steps": [
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a51", "position": 0, "kind": "spokenAnswer",
         "content": {"language": "en", "prompt": "Fale em voz alta",
           "targetText": "There are two bedrooms and a small balcony.", "romanization": null,
           "translation": "Tem dois quartos e uma varanda pequena."}},
        {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a53", "position": 1,
         "kind": "summary", "content": {"ideas": [{"text": "There is, there are."}]}}]}}
    """#

  private static let practice = #"""
    {"trueFalseLabels": "trueFalse", "roundId": "e24b324e-592e-4220-9d1a-169afae3867c", "progress": [], "practice": [
      {"cause": "gap", "drill": {"kind": "retry", "lesson": null},
       "ideasFirst": false, "mistakeId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a61", "questions": [],
       "showing": "mistake:0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a61:1",
       "snapshot": {"answer": "Is the apartment steel available?",
         "question": "Fale em voz alta\n\nIs the apartment still available?"},
       "tutorAvailable": true,
       "lesson": {"language": "pt", "lessonId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a5c",
         "level": "beginner", "targetLanguage": "en",
         "step": {"id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a62", "position": 12,
           "kind": "spokenAnswer", "content": {"language": "en", "prompt": "Fale em voz alta",
             "targetText": "Is the apartment still available?", "romanization": null,
             "translation": "O apartamento ainda está disponível?"}}}}]}
    """#

  static var sentences: [PronunciationRound.Sentence] {
    get throws {
      try JSONDecoder().decode(
        Components.Schemas.PronunciationReviews.self, from: Data(reviews.utf8)
      ).sentences
    }
  }

  private static let reviews = #"""
    {"goalId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a40", "language": "en", "nextDay": null,
     "sentences": [{"audioUrl": null, "id": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a81",
       "pieces": [{"focus": false, "text": "Is the apartment "}, {"focus": true, "text": "still"},
         {"focus": false, "text": " available?"}],
       "respelling": "STIL", "romanization": null,
       "tip": "O i é curto e rápido, como em “til”. Se esticar, vira *steel*, aço.",
       "word": "still"}]}
    """#

  private static let pronunciationGrade = #"""
    {"attemptId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a91",
     "disputeId": "0198c7a1-1c2d-4e5f-8a9b-0c1d2e3f4a91", "isCorrect": false, "pieces": [
      {"heard": null, "status": null, "text": "Is the apartment "},
      {"heard": "steel", "status": "different", "text": "still"},
      {"heard": null, "status": null, "text": " available?"}]}
    """#
}

/// How far "I said it right" has gone in a picture, and how the server answered it: `counted` when
/// the take had already counted, `failed` when the request didn't get through.
private enum DisputeStage: String, CaseIterable {
  case wrong
  case disputed
  case sent
  case counted
  case failed

  @MainActor
  func drive(_ dispute: SpokenTakeDispute?) async {
    guard let dispute, self != .wrong else { return }
    dispute.dispute()
    await dispute.settled()
    if self == .sent {
      dispute.sendRecording()
    }
  }
}
