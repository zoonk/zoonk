/// What a run ran: the program and the lines it read, each byte for byte.
public struct EditorSource: Equatable, Sendable {
  public let text: String
  public let input: [String]

  public init(_ text: String, input: [String] = []) {
    self.text = text
    self.input = input
  }

  public static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.text.isSameProgram(as: rhs.text) && sameInput(lhs.input, rhs.input)
  }

  public static func sameInput(_ first: [String], _ second: [String]) -> Bool {
    first.count == second.count && zip(first, second).allSatisfy { $0.isSameProgram(as: $1) }
  }
}

public struct EditorRun: Equatable, Sendable {
  private var shownSource: EditorSource?
  public private(set) var isStale = false
  /// Stale only because the input changed, so the note names the input.
  public private(set) var isInputStale = false

  public init() {}

  public mutating func edit(_ code: String, input: [String] = []) {
    let current = EditorSource(code, input: input)
    isStale = shownSource != current
    isInputStale =
      isStale && shownSource.map { $0.text.isSameProgram(as: code) } == true
  }

  public mutating func show(
    ran: String, input ranInput: [String] = [], current: String, currentInput: [String] = []
  ) {
    shownSource = EditorSource(ran, input: ranInput)
    edit(current, input: currentInput)
  }
}
