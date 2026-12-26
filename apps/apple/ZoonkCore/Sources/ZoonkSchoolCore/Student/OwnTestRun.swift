import Foundation
import Observation
import ZoonkCore

/// A test as the student it was given to has it.
public struct OwnTest<Question: Sendable, Answer: Codable & Equatable & Sendable>: Sendable {
  public enum State: Hashable, Sendable {
    case closed, done, early, open
  }

  /// Theirs, once they start.
  public struct Open: Sendable {
    public let workID: String
    public let questions: [AskedOnTest<Question>]
    /// What they said so far, and when, by question.
    public let said: [String: (answer: Answer, at: Date?)]
    /// By the school's clock. Nil for no clock.
    public let endsAt: Date?

    public init(
      workID: String, questions: [AskedOnTest<Question>],
      said: [String: (answer: Answer, at: Date?)], endsAt: Date?
    ) {
      self.workID = workID
      self.questions = questions
      self.said = said
      self.endsAt = endsAt
    }
  }

  public let state: State
  public let title: String
  /// How many it asks in all.
  public let total: Int
  public let minutes: Int?
  /// The year's first: each question follows from the last answer, so there's no going back.
  public let isFirst: Bool
  /// For a student whose paper would be printed larger.
  public let isLarge: Bool
  public let isAgain: Bool
  public let seesResults: Bool
  public let open: Open?

  public init(
    state: State, title: String, total: Int, minutes: Int?, isFirst: Bool, isLarge: Bool,
    isAgain: Bool, seesResults: Bool, open: Open?
  ) {
    self.state = state
    self.title = title
    self.total = total
    self.minutes = minutes
    self.isFirst = isFirst
    self.isLarge = isLarge
    self.isAgain = isAgain
    self.seesResults = seesResults
    self.open = open
  }
}

/// Each throws `APIError` or `SchoolRefusal`.
@MainActor
public protocol OwnTestAPI<Question> {
  associatedtype Question: Sendable

  func beat(_ workID: String) async throws -> TestBeat<Question>
  func handIn(_ workID: String) async throws
}

/// A test being taken. The school keeps the time and every answer: this says it's still there, hears
/// how much is left and shows what's said at once. An answer waits for the line and never for the
/// screen.
@MainActor
@Observable
public final class OwnTestRun<Question: Sendable, Answer: Codable & Equatable & Sendable> {
  public struct Running: Sendable {
    public let workID: String
    public let title: String
    public let isFirst: Bool
    public let isLarge: Bool
    public let total: Int
    /// The year's first has only the one it asks now.
    public fileprivate(set) var questions: [AskedOnTest<Question>]
    public fileprivate(set) var answers: [String: Answer]
    /// Past the last one is the last look.
    public fileprivate(set) var index: Int
    /// How many the year's first asked before this one.
    public fileprivate(set) var asked = 0
    /// By the school's clock. Nil for no clock.
    public fileprivate(set) var endsAt: Date?

    public var question: AskedOnTest<Question>? {
      isFirst ? questions.first : questions.indices.contains(index) ? questions[index] : nil
    }

    /// Of each question, in order.
    public var answered: [Bool] { questions.map { answers[$0.id] != nil } }

    /// The year's first goes on only from an answer.
    public var canGoOn: Bool {
      !isFirst || question.map { answers[$0.id] != nil } ?? false
    }
  }

  public static var mostText: Int { 20_000 }
  /// Long enough that a number half typed isn't an answer.
  private static var typing: Duration { .milliseconds(1200) }

  public typealias Keep = (_ answers: [String: Answer], _ left: Duration?) -> Void

  public private(set) var running: Running?
  public private(set) var isOver = false
  /// It ended with something they said that never got there, so it isn't all handed in.
  public private(set) var hasLost = false
  /// Handing in, or waiting for the year's first test to say what it asks next.
  public private(set) var isMoving = false
  /// Handing in didn't get through.
  public private(set) var hasFailed = false
  public var time: QuestionTime

  private let api: any OwnTestAPI<Question>
  private let waiting: WaitingChanges
  private let kind: TestAnswers<Question, Answer>
  @ObservationIgnored private let clock: ServerClock
  @ObservationIgnored private let whenOver: () -> Void
  @ObservationIgnored private let keep: Keep
  @ObservationIgnored private let pause: (Duration) async throws -> Void
  @ObservationIgnored private let screen = UUID()
  /// Said and not on its way yet: half a number isn't an answer, and the year's first sends one with
  /// Next.
  @ObservationIgnored private var held: SaidOnTest<Answer>?
  @ObservationIgnored private var soon: Task<Void, Never>?
  /// They've answered or gone on, so what's read from now on only adds to it.
  @ObservationIgnored private var isUnderWay = false
  /// The questions they answered on this screen.
  @ObservationIgnored private var touched: Set<String> = []

  /// `keep` hears how the test stands each time something is said and as they leave, so it opens again
  /// as it was. `whenOver` hears once that there's nothing left to answer.
  public init(
    api: any OwnTestAPI<Question>, waiting: WaitingChanges, kind: TestAnswers<Question, Answer>,
    clock: ServerClock, time: QuestionTime = QuestionTime(), keep: @escaping Keep = { _, _ in },
    whenOver: @escaping () -> Void = {},
    pause: @escaping (Duration) async throws -> Void = { try await Task.sleep(for: $0) }
  ) {
    self.api = api
    self.waiting = waiting
    self.kind = kind
    self.clock = clock
    self.time = time
    self.keep = keep
    self.whenOver = whenOver
    self.pause = pause
  }

  /// Whether something said is only on this device because it didn't get through.
  public var isUnsent: Bool { unsent.contains(where: \.wasTried) }

  /// What was said and the school doesn't have yet.
  private var unsent: [Waiting<SaidOnTest<Answer>>] {
    waiting.own(kind).filter { $0.content.workID == running?.workID }
  }

  /// How much time is left. Nil for no clock.
  public var left: Duration? {
    running?.endsAt.map { .seconds(max(0, $0.timeIntervalSince(clock.now))) }
  }

  /// Each read of the test. The first may be what this device kept, so until they do something a
  /// later one begins it again, and after that it only adds what was said elsewhere.
  public func take(_ read: OwnTest<Question, Answer>) async {
    guard let open = read.open else {
      if running != nil { end() }
      return
    }

    await waiting.load()
    guard running?.workID == open.workID, isUnderWay || isOver else { return begin(read, open) }
    running?.endsAt = open.endsAt
    running?.answers.merge(answers(in: open).filter { !touched.contains($0.key) }) { $1 }
    if read.isFirst, held == nil, !isMoving { running?.questions = open.questions }
  }

  /// What the school has, with what an earlier screen said and couldn't send, unless something newer
  /// was said elsewhere since.
  private func answers(in open: OwnTest<Question, Answer>.Open) -> [String: Answer] {
    let left = waiting.own(kind).map(\.content).filter { said in
      said.workID == open.workID
        && (open.said[said.questionID]?.at.map { said.at > $0 } ?? true)
    }

    // Setting nothing takes out what they cleared.
    return left.reduce(into: open.said.mapValues(\.answer)) { $0[$1.questionID] = $1.answer }
  }

  private func begin(_ read: OwnTest<Question, Answer>, _ open: OwnTest<Question, Answer>.Open) {
    let answers = answers(in: open)
    (isOver, hasLost, isUnderWay, touched) = (false, false, false, [])
    running = Running(
      workID: open.workID, title: read.title, isFirst: read.isFirst, isLarge: read.isLarge,
      total: read.total, questions: open.questions, answers: answers,
      index: open.questions.firstIndex { answers[$0.id] == nil } ?? open.questions.count,
      endsAt: open.endsAt)
    time.restart()
    kind.follow(open.workID, as: screen) { [weak self] in self?.hear($0) }
  }

  private func hear(_ beat: TestBeat<Question>) {
    clock.hear(beat.now)
    guard !beat.isOver else { return end() }
    running?.endsAt = beat.endsAt

    if case .next(let next) = beat.after, running?.isFirst == true {
      running?.questions = [next].compactMap(\.self)
      running?.asked += 1
      time.restart()
    }
  }

  private func end() {
    guard !isOver, let running else { return }
    // Half a number is an answer that never got there too.
    flush()
    isOver = true
    hasLost = waiting.turnDown(
      kind.name, under: SaidOnTest<Answer>.places(in: running.workID))
    whenOver()
  }

  /// A pick is sent at once. What's typed waits for a pause, or for the next question. What's cleared
  /// is taken back, unless nothing was there.
  public func say(_ answer: Answer?, isTyped: Bool) {
    guard let now = running, !isOver, let question = now.question else { return }
    guard answer != nil || now.answers[question.id] != nil else { return }
    if held?.questionID != question.id { flush() }
    isUnderWay = true
    touched.insert(question.id)
    running?.answers[question.id] = answer
    held = SaidOnTest(
      workID: now.workID, questionID: question.id, answer: answer, at: clock.now,
      durationMs: time.milliseconds, submissionID: UUID())
    soon?.cancel()

    guard !now.isFirst else {
      if answer == nil { held = nil }
      return
    }

    if isTyped {
      soon = Task {
        guard (try? await pause(Self.typing)) != nil, !Task.isCancelled else { return }
        flush()
      }
    } else {
      flush()
    }
  }

  /// Keeps what's said on the device, on its way to the school.
  private func flush() {
    soon?.cancel()
    guard let said = held else { return }
    held = nil
    waiting.put(kind, place: said.place, label: running?.title ?? "") { _ in said }
    keepIt()
  }

  private func keepIt() {
    guard let running, isUnderWay, !isOver else { return }
    keep(running.answers, left)
  }

  /// The app is leaving the screen, and what's typed would leave with it.
  public func leave() {
    if running?.isFirst == false { flush() }
    keepIt()
  }

  /// The screen is gone for good.
  public func close() {
    leave()
    kind.unfollow(screen)
  }

  public func open(_ index: Int) {
    flush()
    isUnderWay = true
    hasFailed = false
    time.restart()
    running?.index = index
  }

  public func goOn() {
    guard let now = running, !isMoving, now.canGoOn else { return }
    guard now.isFirst else { return open(now.index + 1) }
    isMoving = true

    Task {
      flush()
      // The school picks the next question from this answer, so this one waits for the line.
      await waiting.sendAll()
      isMoving = false
    }
  }

  public func handIn() { finish(isByTheClock: false) }

  /// The school gives back time nobody was here for, so it's asked first. It ends it by itself for
  /// someone whose line is down.
  public func timeUp() { finish(isByTheClock: true) }

  private func finish(isByTheClock: Bool) {
    guard let now = running, !isMoving, !isOver else { return }
    isMoving = true
    hasFailed = false

    Task {
      flush()
      await waiting.sendAll()
      let isTime = if isByTheClock { await isTimeOver() } else { true }

      if isTime, !isOver {
        do {
          guard unsent.isEmpty else { throw APIError.network }
          try await api.handIn(now.workID)
          end()
        } catch {
          hasFailed = !isByTheClock
        }
      }

      isMoving = false
    }
  }

  /// Says the screen is still there, and hears how much is left. False when nobody answered.
  @discardableResult
  public func beat() async -> Bool {
    guard let workID = running?.workID, !isOver else { return false }
    guard let beat = try? await api.beat(workID), running?.workID == workID else { return false }
    hear(beat)
    return true
  }

  private func isTimeOver() async -> Bool { await beat() && left == .zero }
}
