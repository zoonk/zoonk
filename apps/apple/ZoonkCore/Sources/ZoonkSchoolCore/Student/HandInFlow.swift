import Foundation
import Observation
import ZoonkCore

/// Something a student put in, kept by the school under `name`.
public struct HandedInFile: Hashable, Identifiable, Sendable {
  public enum Kind: Hashable, Sendable {
    case file, photo, voice
  }

  public let kind: Kind
  public let name: String

  public init(kind: Kind, name: String) {
    self.kind = kind
    self.name = name
  }

  public var id: String { name }
}

/// A file as it goes out.
public struct FileToSend: Hashable, Sendable {
  public let name: String
  /// Such as `image/jpeg`.
  public let type: String
  public let data: Data

  public init(name: String, type: String, data: Data) {
    self.name = name
    self.type = type
    self.data = data
  }
}

/// What came of reading something they picked.
public enum PickedFile: Hashable, Sendable {
  /// What one request to the school's side may carry (the web's `MAX_WORK_FILE_MB`).
  public static let mostMegabytes = 4
  public static let mostFiles = 10

  case ready(FileToSend)
  case tooBig
  case unreadable

  public init(_ file: FileToSend) {
    self = file.data.count > Self.mostMegabytes * 1024 * 1024 ? .tooBig : .ready(file)
  }
}

/// What was asked for, with what they've put in so far.
public struct HandInTask: Hashable, Sendable {
  public enum State: Hashable, Sendable {
    case checked, handedIn, open
  }

  public var state: State
  public var files: [HandedInFile]
  public var text: String
  /// Nil until they put something in.
  public var workID: String?
  /// It asks for their own words.
  public let asksText: Bool
  /// It's a text their teacher reads for something, so a photo of a page becomes words.
  public let isText: Bool
  public let isYearOpen: Bool

  public init(
    state: State, files: [HandedInFile], text: String, workID: String?, asksText: Bool,
    isText: Bool, isYearOpen: Bool
  ) {
    self.state = state
    self.files = files
    self.text = text
    self.workID = workID
    self.asksText = asksText
    self.isText = isText
    self.isYearOpen = isYearOpen
  }

  public var isOpen: Bool { state == .open && isYearOpen }
}

/// Each throws `APIError` or `SchoolRefusal`.
@MainActor
public protocol HandInAPI {
  /// What the school has now.
  func read() async throws -> HandInTask
  /// `pasted` when a piece of it came from somewhere else.
  func keepDraft(_ text: String, pasted: Bool) async throws
  /// Everything that's in now, and the work it's in.
  func send(_ file: FileToSend) async throws -> (files: [HandedInFile], workID: String)
  func remove(_ name: String) async throws -> [HandedInFile]
  /// `text` is nil where none was asked for.
  func handIn(_ text: String?, pasted: Bool) async throws
  func takeBack(_ workID: String) async throws
  /// The words on a photo of their page. Nil when it stays a photo, for the teacher to read.
  func readPage(_ name: String, in workID: String) async throws -> String?
}

/// What's written and not at the school yet.
public struct UnsavedText: Codable, Equatable, Sendable {
  public let text: String
  /// What the school had then, or was sent and may have. Once it has something else, they wrote on
  /// somewhere else since, and that's the newer one.
  let over: [String]
}

/// What somebody wrote and the school doesn't have yet, on this device and theirs alone.
@MainActor
public protocol DraftKeeping {
  func read() async -> UnsavedText?
  func keep(_ left: UnsavedText) async
  func forget() async
}

/// Something being handed in. What's written is kept on the device at once, and at the school a
/// moment after they stop, so a tablet that dies loses a word at most.
@MainActor
@Observable
public final class HandInFlow {
  /// What a press led to, said in passing.
  public enum Trouble: Hashable, Sendable {
    case alreadyRead, notSaved, notSent, otherKind, tooBig, tooMany
  }

  /// A file that didn't get through and can go again.
  public struct Unsent: Hashable, Identifiable, Sendable {
    public let id: Int
    public let file: FileToSend
  }

  /// While a photo of a page becomes words, and after: they're the student's to put right.
  public enum PageNote: Hashable, Sendable {
    case checkIt, reading
    /// No more pages are read today, so this one is typed or handed in.
    case typeIt
  }

  public static let mostText = 20_000
  public static let longestVoice = Duration.seconds(5 * 60)
  private static let savedAfter = Duration.milliseconds(1200)

  /// Nil until it was read.
  public private(set) var task: HandInTask?
  public var text = "" {
    didSet { if text != oldValue { wrote() } }
  }
  public var trouble: Trouble?
  /// Handing in, taking it back or taking a file out.
  public private(set) var isSending = false
  public private(set) var uploading = 0
  public private(set) var unsent: [Unsent] = []
  private var reading = 0
  private var wasRead = false
  private var isEnough = false

  private let api: any HandInAPI
  private let draft: any DraftKeeping
  private let pause: (Duration) async throws -> Void
  @ObservationIgnored private var paste = PasteWatch()
  /// The school's text as it was last read or saved.
  @ObservationIgnored private var saved = ""
  /// What the box holds until they write in it.
  @ObservationIgnored private var shown = ""
  /// It was sent, and nobody said it arrived.
  @ObservationIgnored private var inDoubt: String?
  /// What an earlier visit left here.
  @ObservationIgnored private var left: UnsavedText?
  /// The school said on this visit what it has. The page may have opened on an older read, and what's
  /// sent takes the place of all that's there.
  @ObservationIgnored private var hasHeard = false
  @ObservationIgnored private var soon: Task<Void, Never>?
  @ObservationIgnored private var saving: Task<Void, Never>?
  @ObservationIgnored private var uploads: Task<Void, Never>?
  @ObservationIgnored private var nextID = 0

  public init(
    api: any HandInAPI, draft: any DraftKeeping,
    pause: @escaping (Duration) async throws -> Void = { try await Task.sleep(for: $0) }
  ) {
    self.api = api
    self.draft = draft
    self.pause = pause
  }

  public var isOpen: Bool { task?.isOpen == true }

  public var pageNote: PageNote? {
    if reading > 0 { return .reading }
    if isEnough { return .typeIt }
    return wasRead ? .checkIt : nil
  }

  public var mayHandIn: Bool {
    let isEmpty = text.allSatisfy(\.isWhitespace) && task?.files.isEmpty != false
    return !isEmpty && uploading == 0 && unsent.isEmpty && reading == 0
  }

  /// Each read of it. What they're in the middle of stays theirs.
  public func take(_ read: HandInTask) async {
    if task == nil {
      let left = read.isOpen ? await draft.read() : nil
      guard task == nil else { return }
      self.left = left
      show(read)
    } else if !isSending, uploading == 0, read != task {
      show(read)
    }
  }

  /// The box holds the newest of what they wrote, and both when they were writing here too.
  private func show(_ read: HandInTask) {
    let (now, before) = (read.text, saved)
    let isWriting = text != shown
    let isNews = !known.contains(now)
    saved = now
    task = read

    if !isWriting {
      shown = left.flatMap { $0.over.contains(now) ? $0.text : nil } ?? now
      text = shown
    } else if isNews {
      text = Self.join(now, text.hasPrefix(before) ? String(text.dropFirst(before.count)) : text)
    }

    paste.note(text)
  }

  private var known: [String] { [saved, inDoubt].compactMap(\.self) }

  private static func join(_ first: String, _ then: String) -> String {
    [first, then].map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
      .filter { !$0.isEmpty }.joined(separator: "\n\n")
  }

  /// `words` came from the clipboard into the text as it is.
  public func pasted(_ words: String) {
    paste.paste(words, into: text)
  }

  private func wrote() {
    paste.note(text)
    soon?.cancel()
    guard isOpen, text != saved || text != shown else { return }
    let now = UnsavedText(text: text, over: known)

    soon = Task {
      await draft.keep(now)
      guard (try? await pause(Self.savedAfter)) != nil, !Task.isCancelled else { return }
      save()
    }
  }

  /// One at a time, so an older text never arrives after a newer one. Quiet: the text stays on the
  /// device, and goes again.
  private func save() {
    saving = Task { [before = saving] in
      await before?.value
      try? await hear()
      guard hasHeard, isOpen, text != saved else { return }
      try? await send(text) { try await api.keepDraft($0, pasted: $1) }
    }
  }

  /// What they wrote on another device since is on the screen before anything takes its place.
  private func hear() async throws {
    guard !hasHeard else { return }
    show(try await api.read())
    inDoubt = nil
    hasHeard = true
  }

  private func send(
    _ now: String, _ write: (_ text: String, _ pasted: Bool) async throws -> Void
  ) async throws {
    let pastes = paste.pastes
    inDoubt = now

    do {
      try await write(now, paste.hasPasted)
    } catch {
      hasHeard = false
      throw error
    }

    paste.tell(of: pastes)
    (saved, shown, inDoubt, left) = (now, now, nil, nil)
    task?.text = now
    if text == now { await draft.forget() }
  }

  /// The page or the app is leaving the screen, and what's written goes to the school now.
  public func leave() {
    soon?.cancel()

    if isOpen, !isSending, text != saved {
      let now = UnsavedText(text: text, over: known)
      Task { await draft.keep(now) }
      save()
    }

    // Another device may be next.
    saving = Task { [before = saving] in
      await before?.value
      hasHeard = false
    }
  }

  // MARK: Files

  /// Each is read and sent in its turn, so the list one brings back never takes a later one's place.
  public func add(_ picked: [@Sendable () async -> PickedFile]) {
    uploading += picked.count

    for read in picked {
      inTurn { [self] in
        switch await read() {
        case .ready(let file): await send(file)
        case .tooBig: trouble = .tooBig
        case .unreadable: trouble = .otherKind
        }
      }
    }
  }

  public func retry(_ one: Unsent) {
    discard(one)
    add([{ .ready(one.file) }])
  }

  public func discard(_ one: Unsent) {
    unsent.removeAll { $0.id == one.id }
  }

  private func inTurn(_ work: @escaping @MainActor () async -> Void) {
    let before = uploads

    uploads = Task {
      await before?.value
      await work()
      uploading -= 1
    }
  }

  private func send(_ file: FileToSend) async {
    trouble = nil

    do {
      let now = try await api.send(file)
      task?.files = now.files
      task?.workID = now.workID

      if task?.isText == true, let page = now.files.last, page.kind == .photo {
        read(page: page.name, in: now.workID)
      }
    } catch let refusal as SchoolRefusal {
      trouble = refusal.reason == "tooManyFiles" ? .tooMany : .otherKind
    } catch is CancellationError {
      return
    } catch {
      unsent.append(Unsent(id: nextID, file: file))
      nextID += 1
      trouble = .notSent
    }
  }

  private func read(page name: String, in workID: String) {
    reading += 1

    Task {
      let words: String?

      do {
        words = try await api.readPage(name, in: workID)
        isEnough = false
      } catch {
        // A photo nobody could read is handed in as it is.
        words = nil
        isEnough = (error as? SchoolRefusal)?.isTooManyTries == true
      }

      reading -= 1
      guard let words, !words.isEmpty else { return }
      wasRead = true
      text = Self.join(text, words)
    }
  }

  public func remove(_ name: String) {
    change { [self] in task?.files = try await api.remove(name) }
  }

  // MARK: Handing in

  public func handIn() {
    guard mayHandIn else { return }
    soon?.cancel()
    let seen = text

    change { [self] in
      await saving?.value
      try await hear()
      // Written or handed in somewhere else since: that's on the screen now, for them to see first.
      guard isOpen, text == seen else { return }
      let asksText = task?.asksText == true
      try await send(seen) { try await api.handIn(asksText ? $0 : nil, pasted: $1) }
      task?.state = .handedIn
    }
  }

  public func takeBack() {
    guard let workID = task?.workID else { return }

    change { [self] in
      try await api.takeBack(workID)
      task?.state = .open
    }
  }

  private func change(_ write: @escaping @MainActor () async throws -> Void) {
    guard !isSending else { return }
    isSending = true
    trouble = nil

    Task {
      do {
        try await write()
      } catch is CancellationError {
        // Nobody's here anymore.
      } catch {
        trouble = error is SchoolRefusal && task?.state == .handedIn ? .alreadyRead : .notSaved
      }

      isSending = false
    }
  }
}
