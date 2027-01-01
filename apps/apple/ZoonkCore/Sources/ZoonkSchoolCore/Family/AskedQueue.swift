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

  /// `id` is the question's message.
  public init(
    id: @escaping (Question) -> String, isMissing: @escaping (Question) -> Bool
  ) {
    self.id = id
    self.isMissing = isMissing
  }

  /// `talks` is how many there are to book.
  public mutating func take(_ asked: [Question], talks: Int) {
    let known = Set(questions.map(id))
    let now = Set(asked.map(id))
    let shown = questions.indices.contains(index) ? id(questions[index]) : nil
    // They went on to a talk, which comes after every question.
    let talk = index > 0 && index >= questions.count ? index - questions.count : nil
    questions =
      asked + questions.filter { kept.contains(id($0)) && !now.contains(id($0)) }

    if let first = asked.first, isMissing(first), !known.contains(id(first)) {
      index = 0
    } else if let shown {
      index = questions.firstIndex { id($0) == shown } ?? min(index, questions.count)
    } else if let talk, talk < talks {
      index = questions.count + talk
    } else {
      index = 0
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
    (said, kept) = ([:], [])
    index = 0
  }
}
