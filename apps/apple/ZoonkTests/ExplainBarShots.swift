#if !targetEnvironment(macCatalyst)
  import SwiftUI
  import XCTest

  @testable import Zoonk

  @MainActor
  final class ExplainBarShots: XCTestCase {
    func testWritesPictures() async throws {
      let folder = URL(
        fileURLWithPath: try XCTUnwrap(ProcessInfo.processInfo.environment["ZOONK_SHOTS"]))
      try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

      let landscape = CGSize(width: 1376, height: 1032)
      let portrait = CGSize(width: 1032, height: 1376)

      for (name, size, text) in [
        ("landscape", landscape, DynamicTypeSize.large),
        ("portrait", portrait, .large),
        ("landscape-11", CGSize(width: 1210, height: 834), .large),
        ("portrait-11", CGSize(width: 834, height: 1210), .large),
        ("landscape-xxxl", landscape, .xxxLarge),
        ("landscape-ax3", landscape, .accessibility3),
      ] {
        try await write(name, size: size, text: text, to: folder) {
          PracticeActionRow {
            PracticeMainButton(title: LocalizedStringResource("Continue", table: "Practice")) {}
            Ask()
          }
        }
      }

      try await write("landscape-long", size: landscape, text: .large, to: folder) {
        PracticeActionRow {
          PracticeMainButton(title: "Weiter zur nächsten Frage") {}
          Ask()
        }
      }

      try await write("landscape-retry", size: landscape, text: .large, to: folder) {
        PracticeActionRow {
          PracticeRetryButton {}
          PracticeMainButton(title: LocalizedStringResource("Continue", table: "Practice")) {}
          Ask()
        }
      }
    }

    private func write(
      _ name: String, size: CGSize, text: DynamicTypeSize, to folder: URL,
      @ViewBuilder bar: @escaping () -> some View
    ) async throws {
      let window = try show(
        PracticeTaskLayout {
          Text(verbatim: "Qual alternativa está correta?").typeStyle(.pageTitle)
        } response: {
          Text(verbatim: "Resposta")
        } actions: {
          bar()
        }
        .sheet(isPresented: .constant(true)) {
          PracticeExplainSheet(close: {}) {
            Text(verbatim: "A crase junta a preposição “a” com o artigo “a”.").typeStyle(.passage)
          } bar: {
            bar()
          }
          .dynamicTypeSize(text)
        }
        .appDependencies(.hosted())
        .environment(AppRouter())
        .dynamicTypeSize(text)
        .measuresWindow())
      window.frame = CGRect(origin: .zero, size: size)
      try await Task.sleep(for: .seconds(3))

      let format = UIGraphicsImageRendererFormat()
      format.scale = 2
      let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      try XCTUnwrap(image.pngData()).write(to: folder.appending(path: "\(name).png"))
      print("SHOT \(name) window=\(window.bounds.size) screen=\(UIScreen.main.bounds.size)")
      window.rootViewController?.dismiss(animated: false)
      window.isHidden = true
    }
  }

  private struct Ask: View {
    var body: some View {
      Button {
      } label: {
        Label {
          Text(verbatim: "Ask Pip")
        } icon: {
          Image(systemName: "bubble.left")
        }
      }
      .tutorAskIcon()
    }
  }
#endif
