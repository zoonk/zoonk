import Foundation
import ImageIO
import Observation
import PDFKit
import UniformTypeIdentifiers

/// A sheet in the pile that isn't one of this test's.
enum Stranger: Hashable {
  case otherTest(className: String, title: String)
  case notInClass
  case unknownTest
}

/// A pile of tests, page by page: whose each one is, what it says, and what a person still has to look
/// at. Every page goes to the school as soon as it's settled, and waits on this device while there's no
/// signal.
@MainActor
@Observable
final class PileModel {
  private(set) var reader: PileReader?
  private(set) var book: PileBook?
  private(set) var shown: ShownRead?
  private(set) var stranger: Stranger?
  /// Counts the pages just read, for the tick that says the next one can come.
  private(set) var ticks = 0
  private(set) var isReadingFile = false
  /// A scanner's file had no sheet of this test in it.
  var hasNoSheet = false

  @ObservationIgnored private let store: TestsStore
  @ObservationIgnored private let assignmentID: String
  @ObservationIgnored private var pile: Pile?
  @ObservationIgnored private var strangerNumber: Int?
  @ObservationIgnored private var turnedDown: Set<UUID> = []

  init(store: TestsStore, assignmentID: String) {
    self.store = store
    self.assignmentID = assignmentID
  }

  /// The pile as the device kept it, then as the school has it. What was read meanwhile stays.
  func open(_ next: Pile) {
    guard next != pile else { return }
    pile = next
    let paper = PilePaper(next.with(store.onDevice(assignmentID).map(\.content)))
    if book == nil { book = PileBook(paper) } else { book?.follow(paper) }
    reader = PileReader(paper) { $0.jpeg }
  }

  /// The school turned some sheets down, so they're back on the pile.
  func putBack(_ refused: [UUID: Int]) async {
    let news = refused.filter { !turnedDown.contains($0.key) }
    guard !news.isEmpty else { return }
    turnedDown.formUnion(news.keys)
    for sheet in news.values { book?.putBack(sheet) }
    // Somebody else may have read some of this pile, and whose sheet is whose changed with it.
    await store.pile(assignmentID).refresh()
  }

  func see(_ seen: SeenPaper, by reader: PileReader) {
    guard reader === self.reader else { return }

    switch seen {
    case .nothing: break
    case .otherTest(let number): meet(number)
    case .sheet(_, let settled): if let settled { take(settled) }
    }
  }

  private func take(_ settled: SettledPage) { move { $0.take(settled) } }

  /// Changes the page a person is asked about.
  func answer(_ change: (inout AskedPage) -> Void) { move { $0.answerAsked(change) } }

  /// Their student wasn't there. The page stays read, so it isn't asked about again while it's in
  /// sight.
  func leaveOut() { move { $0.skipAsked() } }

  /// Puts the page back on the pile, to be read again.
  func forget() {
    leaveOut()
    reader?.readAgain()
  }

  private func move(_ change: (inout PileBook) -> PileBook.Step) {
    guard let pile, var book else { return }
    let step = change(&book)
    self.book = book
    strangerNumber = nil
    stranger = step.isStranger ? .notInClass : nil

    if let shown = step.shown {
      self.shown = shown
      if !shown.isAgain { ticks += 1 }
    }

    for page in step.saved { store.send(SheetOnDevice(page, of: pile, at: .now), of: pile) }
  }

  /// Says which test a sheet is from, asked once while it stays in sight.
  private func meet(_ number: Int) {
    guard let school = pile?.schoolID, strangerNumber != number else { return }
    strangerNumber = number

    Task {
      let found = await store.findOther(in: school, number: number)
      // Another sheet may be in sight by now.
      if strangerNumber == number {
        stranger =
          found.map { .otherTest(className: $0.className, title: $0.title) } ?? .unknownTest
      }
    }
  }

  /// What a school's scanner made of the pile, a page after another.
  func read(_ files: [URL]) async {
    guard !isReadingFile, let reader else { return }
    isReadingFile = true
    hasNoSheet = false
    defer { isReadingFile = false }
    var hasSheet = false

    for await settled in ScannedFiles.read(files, by: reader) {
      hasSheet = true
      take(settled)
    }

    // A scanner takes the questions and the blank backs too, so only a file with no sheet at all is a
    // mistake.
    hasNoSheet = !hasSheet && !Task.isCancelled
  }
}

/// What a school's scanner made of a pile, one page at a time, since a class's is a hundred.
private enum ScannedFiles {
  /// A printed page at about 200 dots an inch, which is what an office scanner makes.
  private static let pageWidth = 1700.0

  static func read(_ files: [URL], by reader: PileReader) -> AsyncStream<SettledPage> {
    AsyncStream { next in
      let reading = Task.detached {
        for file in files {
          let isOurs = file.startAccessingSecurityScopedResource()
          defer { if isOurs { file.stopAccessingSecurityScopedResource() } }

          for index in 0..<pages(in: file) {
            guard !Task.isCancelled else { return next.finish() }

            autoreleasepool {
              if let picture = page(index, of: file).flatMap(GrayImage.init),
                let settled = reader.readStill(picture)
              {
                next.yield(settled)
              }
            }
          }
        }

        next.finish()
      }
      next.onTermination = { _ in reading.cancel() }
    }
  }

  private static func isPDF(_ file: URL) -> Bool {
    UTType(filenameExtension: file.pathExtension)?.conforms(to: .pdf) == true
  }

  private static func pages(in file: URL) -> Int {
    isPDF(file) ? CGPDFDocument(file as CFURL)?.numberOfPages ?? 0 : 1
  }

  /// Nil for one that can't be opened, such as with a password.
  private static func page(_ index: Int, of file: URL) -> CGImage? {
    guard isPDF(file) else {
      return CGImageSourceCreateWithURL(file as CFURL, nil).flatMap {
        // A phone's photo of a page says which side is up.
        CGImageSourceCreateThumbnailAtIndex(
          $0, 0,
          [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: 3000,
          ] as CFDictionary)
      }
    }

    return PDFDocument(url: file)?.page(at: index).flatMap { page in
      let bounds = page.bounds(for: .mediaBox)
      let height = pageWidth * bounds.height / max(bounds.width, 1)
      return page.thumbnail(of: CGSize(width: pageWidth, height: height), for: .mediaBox).cgImage
    }
  }
}

extension GrayImage {
  /// What a student wrote, small enough for a slow line.
  fileprivate var jpeg: Data? {
    guard let picture else { return nil }
    let data = NSMutableData()
    guard
      let destination = CGImageDestinationCreateWithData(
        data, UTType.jpeg.identifier as CFString, 1, nil)
    else {
      return nil
    }

    CGImageDestinationAddImage(
      destination, picture,
      [kCGImageDestinationLossyCompressionQuality: 0.7] as CFDictionary)
    return CGImageDestinationFinalize(destination) ? data as Data : nil
  }
}
