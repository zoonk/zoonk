import Foundation

public struct RoomAnswer: Codable, Hashable, Sendable {
  public let id: UUID
  /// Their enrollment.
  public let studentID: String
  public let choice: Int
  public let at: Date
  /// What the teacher tapped is what the student said, whatever a card nearby shows.
  public let isTapped: Bool

  public init(id: UUID = UUID(), studentID: String, choice: Int, at: Date, isTapped: Bool) {
    self.id = id
    self.studentID = studentID
    self.choice = choice
    self.at = at
    self.isTapped = isTapped
  }
}

public struct AskedQuestion: Codable, Hashable, Identifiable, Sendable {
  /// The question's.
  public let id: String
  /// By enrollment.
  public fileprivate(set) var answers: [String: RoomAnswer] = [:]
  /// Hands the teacher counted for each choice, or in a race for each table that got it.
  public fileprivate(set) var hands: [Int: Int] = [:]
  public fileprivate(set) var isShown = false

  public var answered: Int { answers.count + hands.values.reduce(0, +) }

  /// How many chose each.
  public func bars(_ question: RoomQuestion) -> [Int] {
    (0..<question.choices).map { choice in
      (hands[choice] ?? 0) + answers.values.count { $0.choice == choice }
    }
  }
}

/// One time a teacher asks a class, as their device holds it, as the web's `room-run`. A question goes
/// to the school once its answer is shown, since until then it can still change.
public struct RoomRun: Codable, Hashable, Identifiable, Sendable {
  /// The most a check asks: a few minutes of a class. A test asks every one of its questions.
  private static let checkLength = 5
  private static let raceLength = 8
  public static let fewestTeams = 2
  public static let mostTeams = 4
  /// To go on after a call or a locked screen, and not a day later.
  private static let goesOn: TimeInterval = 60 * 60

  public let id: UUID
  public private(set) var room: Room
  public let set: Room.Questions
  public let usesCards: Bool
  /// Who sits at each table of a race, by enrollment. Empty when it isn't one.
  public let teams: [[String]]
  public private(set) var asked: [AskedQuestion] = []
  public private(set) var isOver = false
  public var movedAt: Date

  /// Nil for a room with nothing to ask.
  public init?(_ room: Room, usesCards: Bool, teams: [[String]] = [], at now: Date) {
    guard let set = room.set, !set.questions.isEmpty else { return nil }
    id = UUID()
    self.room = room
    self.set = set
    self.usesCards = usesCards
    self.teams = teams
    movedAt = now
    next()
  }

  public var isTest: Bool { self.set.testID != nil }
  public var isRace: Bool { !teams.isEmpty }
  /// In a race by hands, each table says how many of it got the question.
  public var countsTables: Bool { isRace && !usesCards }

  public var length: Int {
    isTest
      ? set.questions.count
      : min(isRace ? Self.raceLength : Self.checkLength, set.questions.count)
  }

  public var current: AskedQuestion { asked[asked.count - 1] }
  public var question: RoomQuestion { find(current.id) ?? set.questions[0] }
  public var hasNext: Bool { asked.count < length && pickNext() != nil }

  public func find(_ id: String) -> RoomQuestion? { set.questions.first { $0.id == id } }

  /// Whether it's the one going on for `place`, recent enough to be the same lesson.
  public func goesOn(at place: RoomPlace, now: Date) -> Bool {
    let isSame =
      place.testID != nil
      ? set.testID == place.testID
      : !isTest && room.classID == place.classID
        && [nil, room.classSubjectID].contains(place.classSubjectID)
    return isSame && now.timeIntervalSince(movedAt) < Self.goesOn
  }

  public mutating func answer(_ answer: RoomAnswer) {
    let before = current.answers[answer.studentID]
    let isSettled =
      !answer.isTapped && (before?.isTapped == true || before?.choice == answer.choice)
    guard !current.isShown, !isSettled else { return }
    asked[asked.count - 1].answers[answer.studentID] = answer
  }

  public mutating func countHands(_ choice: Int, _ count: Int) {
    asked[asked.count - 1].hands[choice] = count
  }

  /// In a test nobody sees an answer: what the room said is saved, and the next question is up.
  public mutating func show() {
    asked[asked.count - 1].isShown = true
    if isTest { next() }
  }

  public mutating func next() {
    if asked.count < length, let next = pickNext() {
      asked.append(AskedQuestion(id: next.id))
    } else {
      isOver = true
    }
  }

  public mutating func finish() { isOver = true }

  /// As a device keeps it: first names alone.
  public var withFirstNames: RoomRun {
    var run = self
    run.room = room.withFirstNames
    return run
  }

  private func pickNext() -> RoomQuestion? {
    let left = set.questions.filter { question in !asked.contains { $0.id == question.id } }
    return isRace
      ? Self.pickNextInRace(left, last: asked.last.flatMap { find($0.id) }, share: share)
      : left.first
  }

  /// What part of the room got the last question. Nil when nobody answered.
  private var share: Double? {
    guard let last = asked.last else { return nil }

    if countsTables {
      let seated = teams.reduce(0) { $0 + $1.count }
      return seated > 0 ? Double(last.hands.values.reduce(0, +)) / Double(seated) : nil
    }

    guard let question = find(last.id), last.answered > 0 else { return nil }
    return Double(last.bars(question)[question.right]) / Double(last.answered)
  }

  /// How far each table is, from 0 to 1: a whole table that gets every question reaches the end.
  public var places: [Double] {
    teams.enumerated().map { table, team in
      asked.filter(\.isShown).reduce(0) { $0 + part(of: team, table, in: $1) } / Double(length)
    }
  }

  private func part(of team: [String], _ table: Int, in one: AskedQuestion) -> Double {
    if countsTables {
      return team.isEmpty ? 0 : min(Double(one.hands[table] ?? 0) / Double(team.count), 1)
    }

    let answers = team.compactMap { one.answers[$0] }
    let right = find(one.id)?.right
    return answers.isEmpty
      ? 0 : Double(answers.count { $0.choice == right }) / Double(answers.count)
  }

  /// What part of the room gets a question before a race's next one is a step harder, or easier.
  private static let goesHarder = 0.7
  private static let goesEasier = 0.4

  /// The next question of a race, by a rule anyone can read. When most of the room got the last one the
  /// next is a step harder, when few did it's a step easier, and otherwise it stays. The closest one
  /// left is asked, and the first is an easy one.
  static func pickNextInRace(_ left: [RoomQuestion], last: RoomQuestion?, share: Double?)
    -> RoomQuestion?
  {
    guard let last, let share else { return left.min { $0.level < $1.level } }
    let step = share >= goesHarder ? 1.0 : share < goesEasier ? -1.0 : 0
    let wanted = last.level + step
    // The first of what's as close as another, going the way it's stepping.
    return left.min {
      let (one, other) = (abs($0.level - wanted), abs($1.level - wanted))
      return one == other ? $0.level * step > $1.level * step : one < other
    }
  }
}

/// What a class answered to one question, on its way to the school.
public struct RoomToSend: Codable, Hashable, Sendable {
  public let runID: UUID
  public let by: String
  public let classSubjectID: String
  public let day: String
  public let sealed: String
  public let teams: [[String]]
  public let questionID: String
  public let answers: [RoomAnswer]
  /// Hands for each choice, where the class answered with them.
  public let hands: [Int]?

  public init(_ run: RoomRun, _ asked: AskedQuestion) {
    runID = run.id
    by = run.room.seenBy
    classSubjectID = run.room.classSubjectID
    day = run.room.day
    sealed = run.set.sealed
    teams = run.teams
    questionID = asked.id
    answers = asked.answers.values.sorted { $0.studentID < $1.studentID }
    hands =
      run.usesCards || run.isRace
      ? nil : (0..<(run.find(asked.id)?.choices ?? 0)).map { asked.hands[$0] ?? 0 }
  }

  /// What the waiting change is about.
  public var place: String { "\(runID.uuidString):\(questionID)" }
}
