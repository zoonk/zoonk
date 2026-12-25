import Foundation
import Observation
import ZoonkCore

extension FileToSend {
  public static func voice(_ data: Data) -> FileToSend {
    FileToSend(name: "voice.m4a", type: "audio/mp4", data: data)
  }
}

/// One the school's side already keeps, for the answer that names it.
public struct StoredFile: Hashable, Sendable {
  public let pathname: String
  public let proof: String

  public init(pathname: String, proof: String) {
    self.pathname = pathname
    self.proof = proof
  }
}

public struct FamilyAnswer: Hashable, Sendable {
  public var choice: String?
  public var words: String?
  public var voice: StoredFile?
  public var file: StoredFile?

  public init(
    choice: String? = nil, words: String? = nil, voice: StoredFile? = nil, file: StoredFile? = nil
  ) {
    self.choice = choice
    self.words = words
    self.voice = voice
    self.file = file
  }
}

/// What the school does with an answer.
public enum AfterAnswer: Sendable {
  case known
  /// Nobody knows where the child is, so it's looking for them now.
  case looking
}

/// What a spoken answer sounded like, for its person to look at before it goes.
public struct HeardAnswer: Hashable, Sendable {
  public let choice: String?
  /// Nil when it couldn't be kept, and the words written from it are all there is.
  public let voice: StoredFile?

  public init(choice: String?, voice: StoredFile?) {
    self.choice = choice
    self.voice = voice
  }
}

public struct SpokenWords: Hashable, Sendable {
  public let choice: String?
  public let words: String?

  public init(choice: String?, words: String?) {
    self.choice = choice
    self.words = words
  }
}

/// One message, as whoever has it in front of them answers it: signed in, or by its link.
@MainActor
public protocol FamilyAnswering: Sendable {
  func answer(_ answer: FamilyAnswer, key: UUID) async -> MutationResult<SchoolAnswer<AfterAnswer>>
  func keep(_ file: FileToSend) async -> MutationResult<SchoolAnswer<StoredFile>>
  /// What a voice said, as words and as the answer it sounded like.
  func hear(_ voice: FileToSend) async -> MutationResult<SchoolAnswer<SpokenWords>>
  /// Nil gives the time they had back.
  func book(_ slotID: String?, key: UUID) async -> MutationResult<SchoolAnswer<Bool>>
}

/// Why something they did isn't done, said where they are.
public enum AnswerProblem: Hashable, Sendable {
  case fileNotSent, fileTooBig, fileUnreadable, notSent, timeTaken

  /// Said beside the button that sends files.
  public var isOfFile: Bool { [.fileNotSent, .fileTooBig, .fileUnreadable].contains(self) }
}

/// One family answering one message: with a tap, in words, by voice, with papers, or by taking a
/// time. Each says one thing at a time, and what's on its way goes on after its page closes.
@MainActor
@Observable
public final class AnswerFlow {
  public enum Doing: Hashable, Sendable {
    case choosing(String)
    case hearing
    case sendingFile
    /// Nil gives it back.
    case taking(String?)
    case writing
  }

  /// A page that didn't get through and can go again.
  private struct Paper {
    let file: FileToSend
    /// Where the school put it, when only the answer that names it got lost.
    var stored: StoredFile?
  }

  /// A family tells more than a language learner's one sentence.
  public static let longestVoice: TimeInterval = 90
  public static let mostWords = 2000

  public var words = ""
  public private(set) var heard: HeardAnswer?
  public private(set) var doing: Doing?
  public private(set) var problem: AnswerProblem?

  private var unsent: [Paper] = []
  private let answering: any FamilyAnswering
  /// A try the phone never heard back from may have been saved, so the same answer keeps its key.
  @ObservationIgnored private var sent: (answer: FamilyAnswer, key: UUID)?
  @ObservationIgnored private var visit = 0

  public init(_ answering: any FamilyAnswering) {
    self.answering = answering
  }

  public var canSay: Bool { said != nil || heard != nil }

  /// `next` hears what the school does now, for as long as the page is there.
  public func choose(_ choice: String, then next: @escaping (AfterAnswer) -> Void = { _ in }) {
    run(.choosing(choice)) { await self.save(FamilyAnswer(choice: choice), then: next) }
  }

  public func say() {
    guard canSay else { return }
    let said = said
    let answer = FamilyAnswer(choice: heard?.choice, words: said, voice: heard?.voice)

    run(.writing) {
      guard await self.save(answer) else { return }
      // They may have gone on writing meanwhile.
      if self.said == said { self.words = "" }
      self.heard = nil
    }
  }

  /// A photo taken here is in nobody's library, so it waits here until the school has it.
  public var hasUnsent: Bool { !unsent.isEmpty }

  /// Each is kept as it arrives, in the order they were picked, so one that can't go takes no other
  /// page with it.
  public func send(_ picked: [@Sendable () async -> PickedFile]) {
    run(.sendingFile) {
      let visit = self.visit

      for read in picked {
        switch await read() {
        case .ready(let file):
          // One picked again is the page that waits, which the school may have already.
          let left = self.unsent.first { $0.file == file }
          self.unsent.removeAll { $0.file == file }
          await self.send(left ?? Paper(file: file), in: visit)
        case .tooBig: self.settle(.fileTooBig, in: visit)
        case .unreadable: self.settle(.fileUnreadable, in: visit)
        }
      }
    }
  }

  public func sendAgain() {
    run(.sendingFile) {
      let (left, visit) = (self.unsent, self.visit)
      self.unsent = []
      for paper in left { await self.send(paper, in: visit) }
    }
  }

  private func send(_ paper: Paper, in visit: Int) async {
    var paper = paper

    if paper.stored == nil {
      switch await answering.keep(paper.file) {
      case .done(.done(let file)): paper.stored = file
      case .done(.refused(let refusal)) where refusal.reason == "tooBig":
        return settle(.fileTooBig, in: visit)
      case .done(.refused(let refusal)) where refusal.reason == "unreadable":
        return settle(.fileUnreadable, in: visit)
      case .obsolete: return
      case .done, .failed: break
      }
    }

    if let stored = paper.stored, await save(FamilyAnswer(file: stored)) { return }
    unsent.append(paper)
    settle(.fileNotSent, in: visit)
  }

  /// Kept and written down at once. When nobody could write it down, the school hears it.
  public func hear(_ voice: FileToSend) {
    run(.hearing) {
      let visit = self.visit
      async let kept = self.answering.keep(voice)
      async let spoken = self.answering.hear(voice)
      let (file, said) = (Self.value(of: await kept), Self.value(of: await spoken))
      let words = said?.words ?? ""

      if file == nil, words.isEmpty {
        self.settle(.notSent, in: visit)
      } else {
        self.words = words
        self.heard = HeardAnswer(choice: said?.choice, voice: file)
      }
    }
  }

  /// `next` follows a time that was taken or given back, or that turned out to be gone.
  public func book(_ slotID: String?, then next: @escaping () async -> Void) {
    run(.taking(slotID)) {
      let visit = self.visit

      switch await self.answering.book(slotID, key: UUID()) {
      case .done(.refused(let refusal)):
        self.settle(refusal.reason == "taken" ? .timeTaken : .notSent, in: visit)
      case .failed: self.settle(.notSent, in: visit)
      case .done, .obsolete: break
      }

      await next()
    }
  }

  public func leave() {
    visit += 1
    problem = nil
  }

  private var said: String? {
    let trimmed = words.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? nil : trimmed
  }

  @discardableResult
  private func save(
    _ answer: FamilyAnswer, then next: (AfterAnswer) -> Void = { _ in }
  ) async -> Bool {
    let visit = visit
    let key = sent.flatMap { $0.answer == answer ? $0.key : nil } ?? UUID()
    sent = (answer, key)

    switch await answering.answer(answer, key: key) {
    case .done(.done(let after)):
      sent = nil
      if self.visit == visit { next(after) }
      return true
    case .done(.held):
      sent = nil
      return true
    case .done(.refused), .failed:
      settle(.notSent, in: visit)
      return false
    case .obsolete: return false
    }
  }

  private func settle(_ problem: AnswerProblem, in asked: Int) {
    if visit == asked { self.problem = problem }
  }

  private func run(_ doing: Doing, _ work: @escaping () async -> Void) {
    guard self.doing == nil else { return }
    self.doing = doing
    problem = nil

    Task {
      await work()
      self.doing = nil
    }
  }

  private static func value<Value>(of result: MutationResult<SchoolAnswer<Value>>) -> Value? {
    if case .done(.done(let value)) = result { value } else { nil }
  }
}
