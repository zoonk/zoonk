import SwiftUI
import XCTest

@testable import Zoonk

/// Review renders of every pair of glasses on every buddy and stage, each pair alone in color and
/// outline, and the Challenge wins medal at each tier and size, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/CollectionArtRenderTests`.
/// No goldens: people and agents look at them.
private let kinds: [BuddyKind] = [.zu, .noodle, .beep, .otto]
private let belts: [ProgressBelt] = [.white, .orange, .blue]

/// Unknown to the generated client, a pair draws as round: the sheet then shows it plainly.
private func look(_ kind: BuddyKind, _ belt: ProgressBelt, _ pair: GlassesPair) -> BuddyLook {
  BuddyLook(
    kind: kind, glasses: BuddyGlasses(rawValue: pair.rawValue) ?? .round, belt: belt, energy: 60,
    studiedToday: true)
}

@MainActor
final class CollectionArtRenderTests: XCTestCase {
  func testWritesRenders() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    for dark in [false, true] {
      let mode = dark ? "dark" : "light"
      try await write(
        worn, width: 1000, dark: dark, to: folder.appending(path: "ios-worn-\(mode).png"))
      try await write(
        alone, width: 700, dark: dark, to: folder.appending(path: "ios-alone-\(mode).png"))
    }
  }

  private var worn: some View {
    VStack(alignment: .leading, spacing: 4) {
      ForEach(GlassesPair.allCases, id: \.self) { pair in
        HStack(alignment: .bottom, spacing: 6) {
          Text(verbatim: pair.rawValue).font(.caption2).frame(width: 56, alignment: .leading)
          ForEach(kinds, id: \.self) { kind in
            ForEach(belts, id: \.self) { belt in
              BuddyCharacter(look: look(kind, belt, pair)).frame(width: 52, height: 52)
            }
          }
          ForEach(kinds, id: \.self) { kind in
            BuddyCharacter(look: look(kind, .blue, pair), crop: .face).frame(width: 20, height: 20)
          }
          ForEach(kinds, id: \.self) { kind in
            BuddyCharacter(look: look(kind, .blue, pair), crop: .face).frame(width: 44, height: 44)
          }
        }
      }
    }
  }

  private var alone: some View {
    VStack(alignment: .leading, spacing: 16) {
      ForEach([GlassesTone.color, .outline], id: \.self) { tone in
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(64), spacing: 8), count: 7), spacing: 8)
        {
          ForEach(GlassesPair.allCases, id: \.self) { pair in
            GlassesMark(pair: pair, tone: tone)
              .frame(width: 48)
              .frame(width: 64, height: 64)
              .background(tone == .color ? Color.muted : .clear, in: .rect(cornerRadius: 14))
              .overlay(
                RoundedRectangle(cornerRadius: 14)
                  .strokeBorder(tone == .color ? .clear : Color.border, style: .init(dash: [3])))
          }
        }
      }
      HStack(spacing: 12) {
        ForEach(GlassesPair.allCases, id: \.self) { GlassesMark(pair: $0).frame(width: 32) }
      }
      ForEach([GlassesTone.color, .outline], id: \.self) { tone in
        HStack(alignment: .bottom, spacing: 20) {
          ForEach(MedalTier.allCases, id: \.self) { tier in
            HStack(alignment: .bottom, spacing: 10) {
              ForEach([16.0, 20, 44, 96], id: \.self) { size in
                ChallengeMedal(tier: tier, tone: tone).frame(width: size, height: size)
              }
            }
          }
        }
      }
      HStack(spacing: 6) {
        ChallengeMedal(tier: .silver).frame(width: 16, height: 16)
        Text(verbatim: "7").monospacedDigit()
        Text(verbatim: "Challenge wins").foregroundStyle(.mutedForeground)
      }
      .font(.subheadline)
    }
  }

  private func write(_ view: some View, width: Double, dark: Bool, to file: URL) async throws {
    let window = try show(
      VStack {
        view.padding(16)
        Spacer(minLength: 0)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(.background))
    window.overrideUserInterfaceStyle = dark ? .dark : .light
    window.frame = CGRect(x: 0, y: 0, width: width, height: 1000)
    try await Task.sleep(for: .milliseconds(400))

    let format = UIGraphicsImageRendererFormat()
    format.scale = 2
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)
    window.isHidden = true
  }
}
