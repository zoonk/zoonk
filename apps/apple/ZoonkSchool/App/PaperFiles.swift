import Foundation

/// The one paper somebody has open, as a file another app they share it with can read. A child's
/// marks don't stay on a phone: it goes as another opens, as its person leaves and as the app
/// starts.
@MainActor
final class PaperFiles {
  private let folder = URL.temporaryDirectory.appending(path: "papers", directoryHint: .isDirectory)

  func keep(_ name: String, _ data: Data) throws -> URL {
    forget()
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let safe = name.components(
      separatedBy: CharacterSet(charactersIn: "/\\:*?\"<>|").union(.controlCharacters)
    )
    .joined(separator: " ").trimmingCharacters(in: .whitespaces)
    let file = folder.appending(path: "\(safe.prefix(80)).pdf")
    try data.write(to: file, options: .completeFileProtection)
    return file
  }

  func forget() {
    try? FileManager.default.removeItem(at: folder)
  }
}
