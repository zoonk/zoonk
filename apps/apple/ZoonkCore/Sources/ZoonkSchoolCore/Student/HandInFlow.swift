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

/// Another device handed it in first, and this is what the school has.
public struct HandedInElsewhere: Error {
  let task: HandInTask

  public init(_ task: HandInTask) {
    self.task = task
  }
}

/// Each throws `APIError` or `SchoolRefusal`.
@MainActor
public protocol HandInAPI {
  /// What the school has now: `draft`'s text, or that and what they wrote on another device since.
  /// Throws `HandedInElsewhere` too.
  func keepDraft(_ draft: UnsavedText, pasted: Bool) async throws -> String
  /// Everything that's in now, and the work it's in.
  func send(_ file: FileToSend) async throws -> (files: [HandedInFile], workID: String)
  func remove(_ name: String) async throws -> [HandedInFile]
  /// The words go only where some were asked for. Refused while the school has newer ones.
  func handIn(_ draft: UnsavedText, asksText: Bool, pasted: Bool) async throws
  func takeBack(_ workID: String) async throws
  /// The words on a photo of their page. Nil when it stays a photo, for the teacher to read.
  func readPage(_ name: String, in workID: String) async throws -> String?
}

/// What's written and not at the school yet.
public struct UnsavedText: Codable, Equatable, Sendable {
  public let text: String
  /// What the school had when it last answered, then what it was sent since with no answer. Once it
  /// has something else, they wrote on another device since, and it keeps both.
  public let over: [String]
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
  /// As many as a save may name.
  private static let mostKnown = 4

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
  /// What the school had when it last answered, then what it was sent since with no answer.
  @ObservationIgnored private var known: [String] = []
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

  /// Each read of it. What they're in the middle of stays theirs, and the school joins it with what's
  /// newer there once it's saved.
  public func take(_ read: HandInTask) async {
    let isFirst = task == nil
    let left = isFirst ? await draft.read() : nil
    // A later read may have come first.
    guard isFirst == (task == nil), !isSending, uploading == 0, read != task else { return }

    task = read
    guard isFirst || isSaved else { return }
    known = left?.over ?? [read.text]
    text = left?.text ?? read.text
    wrote()
  }

  private var isSaved: Bool { known.allSatisfy { $0 == text } }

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
    guard isOpen, !isSaved else { return }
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
      if isOpen, !isSaved { try? await keep() }
    }
  }

  private func send<Answer>(
    _ write: (_ draft: UnsavedText, _ pasted: Bool) async throws -> Answer
  ) async throws -> (sent: String, answer: Answer) {
    let (sent, pastes) = (UnsavedText(text: text, over: known), paste.pastes)
    known = Array(known.prefix(Self.mostKnown - 1)) + [sent.text]

    do {
      let answer = try await write(sent, paste.hasPasted)
      paste.tell(of: pastes)
      return (sent.text, answer)
    } catch  where error is SchoolRefusal || error is HandedInElsewhere {
      known = sent.over
      throw error
    }
  }

  /// Leaves what the school has on the screen.
  private func keep() async throws {
    do {
      let (sent, kept) = try await send { try await api.keepDraft($0, pasted: $1) }
      // While they go on writing, the next save brings both.
      if kept == sent || text == sent { await hear(kept, showing: text == sent) }
    } catch let elsewhere as HandedInElsewhere {
      let hadAll = isSaved
      task = elsewhere.task
      if hadAll { await hear(elsewhere.task.text, showing: true) }
    }
  }

  private func hear(_ kept: String, showing: Bool) async {
    known = [kept]
    task?.text = kept
    guard showing else { return }
    text = kept
    await draft.forget()
  }

  /// The page or the app is leaving the screen, and what's written goes to the school now.
  public func leave() {
    soon?.cancel()
    guard isOpen, !isSending, !isSaved else { return }
    let now = UnsavedText(text: text, over: known)
    Task { await draft.keep(now) }
    save()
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

    change { [self] in
      await saving?.value

      do {
        let asksText = task?.asksText == true
        let (sent, _) = try await send { try await api.handIn($0, asksText: asksText, pasted: $1) }
        task?.state = .handedIn
        await hear(sent, showing: text == sent)
      } catch is SchoolRefusal {
        // The school has something newer: that's on the screen now, for them to see first.
        try await keep()
      }
    }
  }

  public func takeBack() {
    guard let workID = task?.workID else { return }

    change { [self] in
      try await api.takeBack(workID)
      task?.state = .open
      // Written here before another device handed it in.
      save()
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
