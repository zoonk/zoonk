import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the update screen, written only on demand and at the simulator's own size:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test
/// ONLY_TESTING=ZoonkTests/UpdateScreenShots TEST_DESTINATION=<device>`.
@MainActor
final class UpdateScreenShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    let shots: [(String, BuddyLook, Bool, DynamicTypeSize, CGSize?)] = [
      ("light", BuddyLook(), false, .large, nil),
      ("dark", BuddyLook(), true, .large, nil),
      ("largest-text", BuddyLook(), false, .accessibility5, nil),
      ("noodle", BuddyLook(kind: .noodle, glasses: .star, belt: .green), false, .large, nil),
      ("beep-dark", BuddyLook(kind: .beep, glasses: .catEye, belt: .blue), true, .large, nil),
    ]
    let resized: [(String, BuddyLook, Bool, DynamicTypeSize, CGSize?)] =
      UIDevice.current.userInterfaceIdiom == .pad
      ? [
        ("landscape", BuddyLook(), false, .large, CGSize(width: 1376, height: 1032)),
        (
          "landscape-largest-text", BuddyLook(), true, .accessibility5,
          CGSize(width: 1376, height: 1032)
        ),
        ("split-view-half", BuddyLook(), false, .large, CGSize(width: 688, height: 1032)),
        (
          "split-view-narrow", BuddyLook(), false, .accessibility5, CGSize(width: 375, height: 1032)
        ),
      ]
      : [
        ("small", BuddyLook(), false, .large, CGSize(width: 375, height: 667)),
        (
          "small-largest-text", BuddyLook(), false, .accessibility5, CGSize(width: 375, height: 667)
        ),
        ("landscape", BuddyLook(), false, .large, CGSize(width: 852, height: 393)),
        (
          "landscape-largest-text", BuddyLook(), false, .accessibility5,
          CGSize(width: 667, height: 375)
        ),
      ]

    for (name, buddy, dark, textSize, size) in shots + resized {
      let window = try show(
        UpdateScreen(buddy: buddy).zoonkStyles().dynamicTypeSize(textSize))
      window.overrideUserInterfaceStyle = dark ? .dark : .light
      if let size { window.frame = CGRect(origin: .zero, size: size) }
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(2))

      let picture = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in
        window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
      }
      try XCTUnwrap(picture.pngData()).write(to: folder.appending(path: "\(name).png"))
      window.isHidden = true
    }
  }
}
