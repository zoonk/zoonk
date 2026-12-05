import UIKit
import XCTest

@testable import Zoonk

/// Measures the key window as `pr:media adopt` takes a render: the layout capture of the frame
/// drawn, with the picture's bytes and build beside it, as `<shot>-<phone|tablet>-light.png` and
/// `.json` in `folder`'s `measured/`. Only with `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`.
@MainActor
func writeMeasuredRender(_ shot: String, in folder: URL) throws {
  guard LayoutCapture.isOn else { return }

  let measured = folder.appending(path: "measured")
  try FileManager.default.createDirectory(at: measured, withIntermediateDirectories: true)
  let size = UIDevice.current.userInterfaceIdiom == .pad ? "tablet" : "phone"
  let name = "\(shot)-\(size)-light"
  var capture = LayoutCaptureWriter.capture(
    scenario: shot, screen: shot, picture: measured.appending(path: "\(name).png"))
  XCTAssertNil(capture["error"], "\(shot): \(capture["error"] ?? "")")

  var picture = try XCTUnwrap(capture["picture"] as? [String: Any])
  picture["build"] = capture["build"]
  capture["picture"] = picture
  try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
    .write(to: measured.appending(path: "\(name).json"))
}
