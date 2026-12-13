import UIKit
import XCTest

@testable import Zoonk

/// Measures the key window for `pnpm verify:alignment`, as `<shot>-<phone|tablet>-light.png`
/// and `.json` in `folder`'s `measured/`. Only with `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`.
@MainActor
func writeMeasuredRender(_ shot: String, in folder: URL) throws {
  guard LayoutCapture.isOn else { return }

  let size = UIDevice.current.userInterfaceIdiom == .pad ? "tablet" : "phone"
  try writeRender(
    scenario: shot, named: "\(shot)-\(size)-light", in: folder.appending(path: "measured"))
}

/// The key window as `pnpm verify:alignment` reads a render: the layout capture of the frame drawn, with
/// the picture's bytes beside it, as `<name>.png` and `.json` in `folder`.
@MainActor
func writeRender(scenario: String, named name: String, in folder: URL) throws {
  try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  let capture = LayoutCaptureWriter.capture(
    scenario: scenario, screen: scenario, picture: folder.appending(path: "\(name).png"))
  XCTAssertNil(capture["error"], "\(name): \(capture["error"] ?? "")")

  try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
    .write(to: folder.appending(path: "\(name).json"))
}
