public struct EditorSource: Equatable, Sendable {
  public let text: String

  public init(_ text: String) {
    self.text = text
  }

  public static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.text.isSameProgram(as: rhs.text)
  }
}

public struct EditorRun: Equatable, Sendable {
  private var shownSource: EditorSource?
  public private(set) var isStale = false

  public init() {}

  public mutating func edit(_ code: String) {
    isStale = shownSource != EditorSource(code)
  }

  public mutating func show(ran: String, current: String) {
    shownSource = EditorSource(ran)
    edit(current)
  }
}
