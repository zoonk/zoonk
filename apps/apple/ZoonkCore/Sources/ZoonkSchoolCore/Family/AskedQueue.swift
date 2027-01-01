/// What a school asks a family, one at a time, in the order the school sends: a child nobody can find
/// comes first, also when it's asked while the family looks at another. What they answered on this
/// visit stays after the rest, to be changed, though the school asks it no more.
public struct AskedQueue<Question> {
  private let id: (Question) -> String
  /// A child nobody can find.
  private let isMissing: (Question) -> Bool

  public private(set) var questions: [Question] = []
  /// By the message, what they pressed.
  public private(set) var said: [String: String] = [:]
  /// Which one shows. Past the last question are the talks to book.
  public private(set) var index = 0
  /// Answered here, also while they pick another answer.
  private var kept: Set<String> = []
  private var hasTaken = false

  /// `id` is the question's message.
  public init(
    id: @escaping (Question) -> String, isMissing: @escaping (Question) -> Bool
  ) {
    self.id = id
    self.isMissing = isMissing
  }

  public mutating func take(_ asked: [Question]) {
    let known = Set(questions.map(id))
    let now = Set(asked.map(id))
    let shown = questions.indices.contains(index) ? id(questions[index]) : nil
    let past = hasTaken ? index - questions.count : nil
    questions =
      asked + questions.filter { kept.contains(id($0)) && !now.contains(id($0)) }
    hasTaken = true

    if let first = asked.first, isMissing(first), !known.contains(id(first)) {
      index = 0
    } else if let shown {
      index = questions.firstIndex { id($0) == shown } ?? min(index, questions.count)
    } else if let past {
      index = questions.count + max(0, past)
    }
  }

  public mutating func answer(_ deliveryID: String, _ choice: String?) {
    said[deliveryID] = choice
    kept.insert(deliveryID)
  }

  /// The next of `count`, which has the talks to book too.
  public mutating func goOn(of count: Int) {
    index = count > 0 ? (index + 1) % count : 0
  }

  public mutating func leave() {
    questions = questions.filter { !kept.contains(id($0)) }
    (said, kept, hasTaken) = ([:], [], false)
    index = 0
  }
}
