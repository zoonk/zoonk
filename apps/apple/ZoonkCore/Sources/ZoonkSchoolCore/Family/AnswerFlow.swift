import Foundation
import Observation
import ZoonkCore

/// A photo, a paper or somebody's own voice, already small enough to send.
public struct FamilyFile: Hashable, Sendable {
  /// Its ending says what it is.
  public let name: String
  public let data: Data

  public init(name: String, data: Data) {
    self.name = name
    self.data = data
  }

  public static func voice(_ data: Data) -> FamilyFile {
    FamilyFile(name: "voice.m4a", data: data)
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
  func keep(_ file: FamilyFile) async -> MutationResult<SchoolAnswer<StoredFile>>
  /// What a voice said, as words and as the answer it sounded like.
  func hear(_ voice: FamilyFile) async -> MutationResult<SchoolAnswer<SpokenWords>>
  /// Nil gives the time they had back.
  func book(_ slotID: String?, key: UUID) async -> MutationResult<SchoolAnswer<Bool>>
}

/// Why something they did isn't done, said where they are.
public enum AnswerProblem: Hashable, Sendable {
  case fileNotSent, notSent, timeTaken
}

/// One family answering one message: with a tap, in words, by voice, with a paper, or by taking a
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

  /// A family tells more than a language learner's one sentence.
  public static let longestVoice: TimeInterval = 90
  public static let mostWords = 2000

  public var words = ""
  public private(set) var heard: HeardAnswer?
  public private(set) var doing: Doing?
  public private(set) var problem: AnswerProblem?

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

  public func send(_ paper: FamilyFile) {
    run(.sendingFile) {
      let visit = self.visit

      switch await self.answering.keep(paper) {
      case .done(.done(let file)): await self.save(FamilyAnswer(file: file))
      case .obsolete: break
      case .done, .failed: self.settle(.fileNotSent, in: visit)
      }
    }
  }

  /// What they picked couldn't be read on this phone.
  public func fileUnreadable() {
    problem = .fileNotSent
  }

  /// Kept and written down at once. When nobody could write it down, the school hears it.
  public func hear(_ voice: FamilyFile) {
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
