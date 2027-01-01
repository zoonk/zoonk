/// Something a school asks a family, by its message.
public protocol AskedOfFamily {
  var deliveryId: String { get }
  var kind: String { get }
}

/// What a school asks a family, one at a time, in the order the school sends: a child nobody can find
/// comes first, also when it's asked while the family looks at another. What they answered on this
/// visit stays after the rest, to be changed, though the school asks it no more.
public struct AskedQueue<Question: AskedOfFamily> {
  public private(set) var questions: [Question] = []
  /// By the message, what they pressed.
  public private(set) var said: [String: String] = [:]
  /// Which one shows. Past the last question are the talks to book.
  public private(set) var index = 0
  /// Answered here, also while they pick another answer.
  private var kept: Set<String> = []
  private var hasTaken = false

  public init() {}

  public mutating func take(_ asked: [Question]) {
    let known = Set(questions.map(\.deliveryId))
    let now = Set(asked.map(\.deliveryId))
    let shown = questions.indices.contains(index) ? questions[index].deliveryId : nil
    let past = hasTaken ? index - questions.count : nil
    questions =
      asked + questions.filter { kept.contains($0.deliveryId) && !now.contains($0.deliveryId) }
    hasTaken = true

    if let first = asked.first, first.kind == "absence", !known.contains(first.deliveryId) {
      index = 0
    } else if let shown {
      index = questions.firstIndex { $0.deliveryId == shown } ?? min(index, questions.count)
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
    questions.removeAll { kept.contains($0.deliveryId) }
    (said, kept, hasTaken) = ([:], [], false)
    index = 0
  }
}
