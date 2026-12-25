import Foundation

/// What a learner did on one turn: every press in order, and whether the app did the turn for them.
public struct TurnWork: Equatable, Sendable {
  public var presses: [String]
  public var shown: Bool

  public init(presses: [String] = [], shown: Bool = false) {
    self.presses = presses
    self.shown = shown
  }
}

/// Where a list of presses leaves a turn, by the rules every app shares (core's `turn-progress.ts`).
public struct TurnProgress: Equatable, Sendable {
  public var isDone: Bool
  /// What the last press says.
  public var line: String?
  public var missed = false
  /// What's been pressed and fits: a build's pieces in order, a tap's places.
  public var placed: [String] = []
  public var scene: [GuideBlock]
  /// What was pressed and didn't fit, out of play until the turn moves on.
  public var struck: [String] = []
}

extension GuideTurn {
  public func progress(_ work: TurnWork) -> TurnProgress {
    switch move {
    case .pick(let pick):
      progress(work.presses, among: pick.options, need: 1)
    case .tap(let tap):
      progress(work.presses, among: tap.places, need: tap.need, elsewhere: tap.elsewhere)
    case .build(let build):
      progress(work.presses, of: build)
    case .type(let typed):
      progress(work.presses, of: typed)
    case .set(let rest):
      progress(work.presses, of: rest)
    case .look(let look):
      TurnProgress(
        isDone: look.press == .continue || !work.presses.isEmpty,
        scene: (work.presses.isEmpty ? nil : look.after) ?? scene)
    case .tool:
      TurnProgress(isDone: true, scene: scene)
    }
  }

  private func progress(
    _ presses: [String], among options: [GuideMove.Option], need: Int, elsewhere: String? = nil
  ) -> TurnProgress {
    let right = Set(options.filter(\.isCorrect).map(\.id))
    let placed = presses.reduce(into: [String]()) { placed, id in
      if right.contains(id), !placed.contains(id) { placed.append(id) }
    }
    let last = presses.last
    let pressed = options.first { $0.id == last }

    return TurnProgress(
      isDone: placed.count >= need,
      line: pressed == nil && last != nil ? elsewhere : pressed?.line,
      missed: last.map { !right.contains($0) } ?? false,
      placed: placed, scene: pressed?.scene ?? scene,
      struck: presses.filter { !right.contains($0) })
  }

  private func progress(_ presses: [String], of build: GuideMove.Build) -> TurnProgress {
    var placed: [String] = []
    var struck: [String] = []

    for id in presses {
      if build.order.indices.contains(placed.count), build.order[placed.count].id == id {
        placed.append(id)
        struck = []
      } else {
        struck.append(id)
      }
    }

    let isDone = placed.count == build.order.count
    let miss = struck.last

    return TurnProgress(
      isDone: isDone,
      line: isDone ? build.line : build.pieces.first { $0.id == miss }?.line,
      missed: miss != nil, placed: placed,
      scene: placed.isEmpty ? scene : build.order[placed.count - 1].scene, struck: struck)
  }

  /// A typed number is pressed as its value ("0.5"), whatever the learner's own notation.
  private func progress(_ presses: [String], of typed: GuideMove.Typed) -> TurnProgress {
    let isDone = presses.last.flatMap(PressedNumber.read).map(typed.accepts.accepts) ?? false

    return TurnProgress(
      isDone: isDone, line: isDone ? typed.line : typed.miss, missed: !presses.isEmpty && !isDone,
      scene: (isDone ? typed.after : nil) ?? scene)
  }

  private func progress(_ presses: [String], of rest: GuideMove.Rest) -> TurnProgress {
    let isDone = presses.last.flatMap(PressedNumber.read).map(rest.right.holds) ?? false
    return TurnProgress(isDone: isDone, line: isDone ? rest.line : nil, scene: scene)
  }
}

extension PracticeGuide {
  /// The tool's own answer closes the practice then, instead of its turns.
  public var endsInGoal: Bool { turns.contains(where: \.isGoal) }
}

extension GuideMove.Rest.Range {
  public func holds(_ value: Double) -> Bool { value >= from && value <= to }
}

extension GuideMove.Typed.Accepts {
  fileprivate func accepts(_ typed: Double) -> Bool {
    abs(typed - value) <= within || also.contains(typed)
  }
}

/// A number as a press keeps it, which every app and core write and read alike.
public enum PressedNumber {
  public static func write(_ value: Double) -> String {
    value == value.rounded() && abs(value) < 1e15 ? String(Int(value)) : String(value)
  }

  /// How many decimals the number has as it's written.
  public static func decimals(_ value: Double) -> Int {
    guard value.isFinite, let point = write(abs(value)).split(separator: ".").dropFirst().first
    else { return 0 }
    return min(point.count, 3)
  }

  static func read(_ press: String) -> Double? {
    Double(press.trimmingCharacters(in: .whitespacesAndNewlines))
  }
}

extension GuideTurn {
  private static let maxPresses = 40

  /// The turn's presses with one more. A learner who keeps missing past the most a turn keeps
  /// replaces the last miss: the first presses are what's graded, and the last is where the turn
  /// stands.
  public func adding(_ press: String, to work: TurnWork) -> [String] {
    let isFull = work.presses.count >= Self.maxPresses && progress(work).missed
    return (isFull ? work.presses.dropLast() : work.presses) + [press]
  }

  /// The presses that finish the turn from where the learner left it, for "Show me".
  public func finishing(_ work: TurnWork) -> [String] {
    switch move {
    case .pick(let pick):
      return pick.options.filter(\.isCorrect).prefix(1).map(\.id)
    case .tap(let tap):
      let placed = progress(work).placed
      return tap.places.filter { $0.isCorrect && !placed.contains($0.id) }
        .prefix(max(tap.need - placed.count, 0)).map(\.id)
    case .build(let build):
      return build.order.dropFirst(progress(work).placed.count).map(\.id)
    case .set(let rest):
      return [PressedNumber.write(rest.answer)]
    case .type(let typed):
      return [PressedNumber.write(typed.accepts.value)]
    case .look, .tool:
      return []
    }
  }

  /// Everything the turn can draw once it's pressed, scene by scene.
  public var laterScenes: [[GuideBlock]] {
    switch move {
    case .build(let build): build.order.map(\.scene)
    case .look(let look): [look.after].compactMap(\.self)
    case .type(let typed): [typed.after].compactMap(\.self)
    case .pick(let pick): pick.options.compactMap(\.scene)
    case .tap(let tap): tap.places.compactMap(\.scene)
    case .set, .tool: []
    }
  }

  /// Looking, and moving a control to a goal in sight, have no wrong answer.
  public var isGraded: Bool {
    switch move {
    case .build, .pick, .tap, .type: true
    case .look, .set, .tool: false
    }
  }

  /// The activity's own check grades the whole tool.
  public var isGoal: Bool {
    if case .tool(let tool) = move { tool.hasGoal } else { false }
  }

  /// Finished by its first presses alone, with nothing shown.
  func isRightAtOnce(_ work: TurnWork) -> Bool {
    let needed =
      switch move {
      case .build(let build): build.order.count
      case .tap(let tap): tap.need
      default: 1
      }
    return !work.shown && progress(TurnWork(presses: Array(work.presses.prefix(needed)))).isDone
  }
}
