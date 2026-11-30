struct EditorSource: Equatable, Sendable {
  let text: String

  init(_ text: String) {
    self.text = text
  }

  static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.text.isSameProgram(as: rhs.text)
  }
}

struct EditorRun: Equatable, Sendable {
  private var shownSource: EditorSource?
  private(set) var isStale = false

  mutating func edit(_ code: String) {
    isStale = shownSource != EditorSource(code)
  }

  mutating func show(ran: String, current: String) {
    shownSource = EditorSource(ran)
    edit(current)
  }
}
