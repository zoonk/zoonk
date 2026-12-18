import SwiftUI

final class MockExportFile: Identifiable, Sendable {
  let url: URL

  init(name: String, data: Data) throws {
    let directory = URL.temporaryDirectory.appending(component: UUID().uuidString)
    url = directory.appending(component: name)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    try data.write(to: url, options: .completeFileProtection)
  }

  deinit {
    try? FileManager.default.removeItem(at: url.deletingLastPathComponent())
  }
}

enum MockExport {
  case ready(MockExportFile)
  case failed

  var file: MockExportFile? {
    if case .ready(let file) = self { file } else { nil }
  }

  @MainActor var note: BarNote? {
    if case .failed = self {
      BarNote(
        LocalizedStringResource("We couldn’t prepare the download. Try again.", table: "Settings"))
    } else {
      nil
    }
  }
}

struct MockShareSheet: UIViewControllerRepresentable {
  let file: MockExportFile

  func makeUIViewController(context: Context) -> UIActivityViewController {
    UIActivityViewController(activityItems: [file.url], applicationActivities: nil)
  }

  func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
