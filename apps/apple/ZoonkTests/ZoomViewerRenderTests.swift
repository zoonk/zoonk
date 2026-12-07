import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class ZoomViewerRenderTests: XCTestCase {
  func testWritesEnlargedMapAndMindMapViewer() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write review renders")
    }
    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    let geometry = try JSONDecoder().decode(
      BaseMapGeometry.self,
      from: Data(
        contentsOf: root.appending(
          path:
            "packages/core/src/library/activities/base-maps/generated/brazil-states.json")))
    let map = LessonMapVisual(
      title: "Literacy across Brazil's states (ages 15 and older)", baseMapId: "brazil-states",
      scale: .ranges,
      unit: "%",
      classes: [
        .init(
          label: "All states", upTo: nil,
          regions: DebugLessonMaps.literacy.classes.flatMap(\.regions))
      ], source: nil)
    let image = UIGraphicsImageRenderer(size: CGSize(width: 800, height: 800)).image { context in
      UIColor.systemBackground.setFill()
      context.fill(CGRect(x: 0, y: 0, width: 800, height: 800))
      let words = "Waves and sound" as NSString
      words.draw(
        at: CGPoint(x: 250, y: 380), withAttributes: [.font: UIFont.systemFont(ofSize: 32)])
    }
    for size in [DynamicTypeSize.large, .accessibility3] {
      try await write(
        LessonMapEnlarged(
          model: LessonMapModel(map: DebugLessonMaps.literacy), geometry: geometry,
          selection: .constant(.mapClass(3))),
        size: size, to: folder.appending(path: "enlarged-short-\(size).png"))
      try await write(
        LessonMapEnlarged(
          model: LessonMapModel(map: map), geometry: geometry,
          selection: .constant(.mapClass(0))),
        size: size, to: folder.appending(path: "enlarged-\(size).png"))
      try await write(
        NavigationStack {
          ZoomableImage(image: image, showsControls: true)
            .taskTitle(Text(verbatim: "Waves and sound"))
            .taskClose { Button(role: .close, action: {}) }
        }, size: size, to: folder.appending(path: "mind-map-\(size).png"))
    }
  }

  private func write(_ view: some View, size: DynamicTypeSize, to file: URL) async throws {
    let window = try show(view.zoonkStyles().environment(\.dynamicTypeSize, size))
    window.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
    try await waitForLayout(in: window)
    try await Task.sleep(for: .seconds(1))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 2
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)
    window.isHidden = true
  }

  func testWritesTwoLineToolbarAtDefaultAndLargeText() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write review renders")
    }
    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    for size in [DynamicTypeSize.large, .accessibility3] {
      try await write(
        NavigationStack {
          VStack {
            Spacer()
            ZoomControls(
              scale: 1.6, canFit: true, maxScale: 5,
              onZoomOut: {}, onFit: {}, onZoomIn: {})
          }
          .taskTitle(
            Text(verbatim: "Literacy across Brazil's states (ages 15 and older)"), maximumLines: 2
          )
          .taskClose { Button(role: .close, action: {}) }
        }, size: size, to: folder.appending(path: "toolbar-\(size).png"))
    }
  }
}
