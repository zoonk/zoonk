public struct CodeHintProgress: Sendable {
  public static let runs = 2
  public static let seconds = 90

  private var matches: Set<Int> = []
  private var error = false
  private var stalled = 0
  public private(set) var clock = 0
  public private(set) var remaining = Duration.seconds(seconds)
  public private(set) var offered = false
  public var asked: Bool { written > 0 || failedOnce }
  public private(set) var written = 0
  public private(set) var solution = false
  public private(set) var previous: String?
  public private(set) var pending = false
  public private(set) var visible: String?
  public var usedHelp: Bool { previous != nil }
  private var stale = false
  public private(set) var failedOnce = false

  public init() {}

  public init(written: Int, solution: Bool, failed: Bool, previous: String?, visible: String?) {
    self.written = min(2, max(0, written))
    self.solution = solution
    failedOnce = failed
    self.previous = previous
    self.visible = visible
  }

  public mutating func elapsed(_ time: Duration) {
    remaining -= time
    if remaining <= .zero { offered = true }
  }

  public mutating func finish(error: Bool, matches: Set<Int>) {
    if (!error && self.error) || !matches.isSubset(of: self.matches) {
      clock += 1
      remaining = .seconds(Self.seconds)
      stalled = 0
    } else {
      stalled += 1
      if stalled >= Self.runs { offered = true }
    }
    self.error = error
    self.matches = matches
  }

  public mutating func ask() -> Bool {
    guard !pending, !solution else { return false }
    pending = true
    stale = false
    return true
  }

  public mutating func change() {
    visible = nil
    stale = true
  }

  public mutating func receive(_ text: String) -> Bool {
    guard pending else { return false }
    pending = false
    failedOnce = false
    written += 1
    solution = written == 2
    guard !stale else { return false }
    visible = text
    previous = text
    return true
  }

  public mutating func cancel() {
    pending = false
  }

  public mutating func failed(refused: Bool) {
    guard pending else { return }
    pending = false
    visible = nil
    solution = refused || failedOnce
    failedOnce = true
  }
}
