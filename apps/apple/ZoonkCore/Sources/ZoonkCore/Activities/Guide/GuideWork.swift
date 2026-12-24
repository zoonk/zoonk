import Foundation

/// What a practice played in turns keeps, to open again where it was. The web keeps the same fields
/// in the practice's draft, so a practice left there goes on here.
public struct GuideWork: Codable, Hashable, Sendable {
  /// Where a practice's draft keeps the turns.
  public static let draftKey = "guide"

  /// The furthest turn reached.
  public var at = 0
  public var presses: [String: [String]] = [:]
  public var shown: [String] = []
  /// What a field holds before it's sent, and where a control stands before it rests.
  public var typing: [String: String] = [:]

  public init() {}

  /// Kept work, open on the first turn it doesn't finish: the lesson can be rewritten while the
  /// learner is away, and a turn left behind can't be answered.
  public init(_ kept: GuideWork?, in guide: PracticeGuide) {
    guard let kept, kept.at >= 0 else { return }
    self = kept
    let open = guide.turns.prefix(kept.at).firstIndex { !$0.progress(kept.work(on: $0)).isDone }
    at = open ?? min(kept.at, guide.turns.count - 1)
  }

  /// A finished practice opened again, from the answer it sent.
  public init(_ answer: PlayedTurns, in guide: PracticeGuide) {
    at = guide.turns.count - 1
    presses = Dictionary(answer.turns.map { ($0.id, $0.presses) }, uniquingKeysWith: { $1 })
    shown = answer.turns.filter(\.shown).map(\.id)
  }

  static func onTool(of guide: PracticeGuide) -> GuideWork {
    var work = GuideWork()
    work.at = guide.turns.count - 1
    return work
  }

  public func work(on turn: GuideTurn) -> TurnWork {
    TurnWork(presses: presses[turn.id] ?? [], shown: shown.contains(turn.id))
  }

  public func played(_ guide: PracticeGuide) -> PlayedTurns {
    PlayedTurns(
      turns: guide.turns.filter { presses[$0.id] != nil }.map { turn in
        let work = work(on: turn)
        return PlayedTurns.Turn(id: turn.id, presses: work.presses, shown: work.shown)
      })
  }
}

extension PracticeDraft {
  /// Work left by an app from before guides: a tool with a goal opens on it, and a practice asked in
  /// turns now starts over.
  func opened(in guide: PracticeGuide) -> PracticeDraft {
    guard answer != nil || !work.isEmpty, work[GuideWork.draftKey] == nil else { return self }
    let kept = guide.endsInGoal ? work : [:]
    let turns = guide.endsInGoal ? GuideWork.onTool(of: guide) : GuideWork()
    guard let turns = try? JSONEncoder().encode(turns),
      let draft = PracticeDraft(
        answer: guide.endsInGoal ? answer : nil, revision: revision, shown: 0,
        work: kept.merging([GuideWork.draftKey: String(decoding: turns, as: UTF8.self)]) { $1 })
    else { return self }
    return draft
  }
}

extension LessonStep {
  /// In the notebook a goal is asked on its own, with the tool it's reached on.
  public var forNotebook: LessonStep {
    guide?.endsInGoal == true ? withoutGuide : self
  }
}

/// A practice's one answer, sent as its last turn is left.
public struct PlayedTurns: Codable, Hashable, Sendable {
  public struct Turn: Codable, Hashable, Sendable {
    public let id: String
    public let presses: [String]
    public let shown: Bool
  }

  private(set) var kind = "turns"
  public let turns: [Turn]

  init(turns: [Turn]) {
    self.turns = turns
  }
}

extension ActivityAnswer {
  public static func turns(_ played: PlayedTurns) throws -> ActivityAnswer {
    try ActivityAnswer(encoding: played)
  }

  public var playedTurns: PlayedTurns? {
    kind == "turns" ? try? decode(as: PlayedTurns.self) : nil
  }
}

extension LessonAnswer {
  /// What the learner did on a practice played in turns. Every miss was put right on the spot, so
  /// its first answer closes it and the lesson's end doesn't ask it again.
  public var playedTurns: PlayedTurns? {
    if case .activity(let answer) = self { answer.playedTurns } else { nil }
  }
}

extension PracticeGuide {
  /// The most slips a practice this long still counts as known with.
  private static let turnsForASlip = 4

  /// Core's `gradeTurns`: right at the first press, turn by turn, with one slip in four or more let
  /// go. A turn the app did is help, never a miss, and turns that don't finish today's guide were
  /// played on an earlier one, so they're done and not judged. Nil for a practice that ends in its
  /// own tool's goal, which takes that tool's answer.
  func grade(_ answer: PlayedTurns, explanation: String?) -> LocalGrade? {
    guard !endsInGoal else { return nil }
    // The first time a turn is named is the one that counts.
    let played = Dictionary(
      answer.turns.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
    let graded = turns.filter(\.isGraded).map { turn in
      let done = played[turn.id]
      return (turn: turn, work: TurnWork(presses: done?.presses ?? [], shown: done?.shown ?? false))
    }
    let own = graded.filter { !$0.work.shown }
    let isJudged = graded.allSatisfy { $0.turn.progress($0.work).isDone } && !own.isEmpty
    let misses = isJudged ? own.filter { !$0.turn.isRightAtOnce($0.work) } : []
    let onlyMiss = misses.count == 1 ? misses.first.flatMap { $0.turn.named($0.work) } : nil

    var grade = LocalGrade(
      isCorrect: isJudged && misses.count <= (own.count >= Self.turnsForASlip ? 1 : 0),
      answerText: onlyMiss?.pressed, correctAnswer: onlyMiss?.right, feedback: explanation)
    if !isJudged { grade.unscored = true }
    return grade
  }
}

extension GuideTurn {
  /// The press that missed and what was right, when words can say both.
  fileprivate func named(_ work: TurnWork) -> (pressed: String, right: String)? {
    guard case .pick(let pick) = move, !pick.isCode,
      let pressed = pick.options.first(where: { $0.id == work.presses.first }),
      let right = pick.options.first(where: \.isCorrect)
    else { return nil }
    return (pressed.text, right.text)
  }
}
