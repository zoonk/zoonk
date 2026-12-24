#if !targetEnvironment(macCatalyst)
  import SwiftUI
  import XCTest

  @testable import Zoonk

  @MainActor
  final class CallResultShots: XCTestCase {
    func testWritesPictures() async throws {
      try await readsWhatVoiceOverReads()
      let json = CallFixtures.practiceCall
        .replacingOccurrences(
          of: "You ordered a coffee and asked for the bill.",
          with: "Você pediu um café e a conta.")
      let conversation = try JSONDecoder().decode(
        LanguageConversation.self, from: Data(json.utf8))
      let day = try JSONDecoder().decode(
        DayResult.self,
        from: Data(
          """
          {"ceremony": null, "certificates": [], "missionMoment": null, "reached": null,
          "stageWon": {"id": "stage-65", "brainPower": 180, "lessonsDone": 6, "number": 65,
          "next": {"lessons": 5, "number": 66, "title": "No mercado"}}}
          """.utf8))
      let window = try show(
        NavigationStack {
          ConversationResultView(
            conversation: conversation, activeGoalID: CallFixtures.goalID, day: day,
            openNextTask: { _ in })
        }
        .appDependencies(.hosted())
        .environment(AppRouter())
        .zoonkStyles())

      try await activate("Revisão", in: window)
      try await activate("Continuar", in: window)
      try await waitForTestCondition("Brain Power didn't show: \(spoken(in: window))") {
        self.spoken(in: window).contains("Suas conversas")
      }
      try await write("result", window)
      try await activate("Continuar", in: window)
      try await write("stage", window)
      print("SHOT spoken \(spoken(in: window))")
    }

    private func write(_ name: String, _ window: UIWindow) async throws {
      try await Task.sleep(for: .seconds(4))
      let format = UIGraphicsImageRendererFormat()
      format.scale = 2
      let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      let path = try XCTUnwrap(ProcessInfo.processInfo.environment["ZOONK_SHOTS"])
      try FileManager.default.createDirectory(atPath: path, withIntermediateDirectories: true)
      try XCTUnwrap(image.pngData()).write(to: URL(fileURLWithPath: "\(path)/ios-\(name).png"))
      print("SHOT \(name) window=\(window.bounds.size)")
    }
  }
#endif
