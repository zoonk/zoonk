import Foundation

/// Core's story beat: one screen of what a finished task earned, in the order core sends them.
enum StoryBeat: Hashable, Identifiable, Sendable {
  case done(Done)
  case duelOutcome(DuelOutcome)
  case level(Level)
  case energy(Energy)
  case missions(Missions)
  case milestone(MilestoneBeat)
  case certificate(CertificateBeat)
  case chapter(Chapter)

  enum TaskKind: String, Decodable, Sendable {
    case learn, review, practice, produce, checkpoint

    init(_ kind: StudyBlock.Kind?) {
      switch kind {
      case .learn: self = .learn
      case .review: self = .review
      case .produce: self = .produce
      case .checkpoint: self = .checkpoint
      default: self = .practice
      }
    }
  }

  enum Mark: String, Decodable, Sendable {
    case right, wrong, partial
  }

  struct Done: Decodable, Hashable, Sendable {
    let id: String
    let brainPower: Int
    let correct: Int
    let total: Int
    let netScore: Int?
    let seconds: Int?
    let taskKind: TaskKind
    var marks: [Mark]?
    var mistakesFixed: Int?

    private enum CodingKeys: String, CodingKey {
      case id, brainPower, correct, total, netScore, seconds, taskKind, marks, mistakesFixed
    }

    init(
      id: String, brainPower: Int, correct: Int, total: Int, netScore: Int?, seconds: Int?,
      taskKind: TaskKind, marks: [Mark]? = nil, mistakesFixed: Int? = nil
    ) {
      self.id = id
      self.brainPower = brainPower
      self.correct = correct
      self.total = total
      self.netScore = netScore
      self.seconds = seconds
      self.taskKind = taskKind
      self.marks = marks
      self.mistakesFixed = mistakesFixed
    }

    init(from decoder: any Decoder) throws {
      let fields = try decoder.container(keyedBy: CodingKeys.self)
      id = try fields.decode(String.self, forKey: .id)
      brainPower = try fields.decode(Int.self, forKey: .brainPower)
      correct = try fields.decode(Int.self, forKey: .correct)
      total = try fields.decode(Int.self, forKey: .total)
      netScore = try fields.decodeIfPresent(Int.self, forKey: .netScore)
      seconds = try fields.decodeIfPresent(Int.self, forKey: .seconds)
      taskKind =
        TaskKind(rawValue: try fields.decode(String.self, forKey: .taskKind)) ?? .practice
      marks = try fields.decodeIfPresent([String].self, forKey: .marks)?.compactMap(Mark.init)
      mistakesFixed = try fields.decodeIfPresent(Int.self, forKey: .mistakesFixed)
    }
  }

  struct DuelOutcome: Decodable, Hashable, Sendable {
    let id: String
    let answered: Int
    let badgeId: String?
    let brainPower: Int
    let correct: Int
    let outcome: String
    let passMark: Int
    let wins: Int?

    var won: Bool { outcome == "won" }
  }

  struct Level: Decodable, Hashable, Sendable {
    let id: String
    let brainPower: Int
    let color: String
    let level: Int
  }

  struct Energy: Decodable, Hashable, Sendable {
    let id: String
    /// The tenth of Energy reached going up (60, 80, 100).
    let reached: Int
  }

  struct Missions: Decodable, Hashable, Sendable {
    struct Bonus: Decodable, Hashable, Sendable {
      let amount: Int
      let paid: Bool
    }

    let id: String
    let bonus: Bonus
    let completed: [StudyMission.Kind]
    let offered: [StudyMission]

    private enum CodingKeys: String, CodingKey {
      case id, bonus, completed, offered
    }

    init(id: String, bonus: Bonus, completed: [StudyMission.Kind], offered: [StudyMission]) {
      self.id = id
      self.bonus = bonus
      self.completed = completed
      self.offered = offered
    }

    init(from decoder: any Decoder) throws {
      let fields = try decoder.container(keyedBy: CodingKeys.self)
      id = try fields.decode(String.self, forKey: .id)
      bonus = try fields.decode(Bonus.self, forKey: .bonus)
      completed = try fields.decode([String].self, forKey: .completed)
        .compactMap(StudyMission.Kind.init(rawValue:))
      offered = try fields.decode([Lossy<StudyMission>].self, forKey: .offered)
        .compactMap(\.value)
    }

    /// The day's last mission landing, which is a peak of its own.
    var isEveryMissionDone: Bool {
      bonus.paid && offered.allSatisfy(\.isDone)
    }

    var justDone: [StudyMission] {
      offered.filter { $0.isDone && completed.contains($0.kind) }
    }
  }

  struct MilestoneBeat: Decodable, Hashable, Sendable {
    let id: String
    let key: String
    let milestoneId: String
    let milestoneKind: String
    var shownAt: String?

    var milestone: Milestone {
      Milestone(id: milestoneId, key: key, kind: milestoneKind)
    }
  }

  struct CertificateBeat: Decodable, Hashable, Sendable {
    let id: String
    let certificate: CertificateFacts
    let code: String
    var shownAt: String?
  }

  struct Chapter: Decodable, Hashable, Sendable {
    let id: String
    let chapterId: String
    let title: String
    var lessons: Int?
  }

  var id: String {
    switch self {
    case .done(let beat): beat.id
    case .duelOutcome(let beat): beat.id
    case .level(let beat): beat.id
    case .energy(let beat): beat.id
    case .missions(let beat): beat.id
    case .milestone(let beat): beat.id
    case .certificate(let beat): beat.id
    case .chapter(let beat): beat.id
    }
  }

  /// Main's `Story Screen Shown` screen name.
  var screen: String {
    switch self {
    case .done: "done"
    case .duelOutcome: "duelOutcome"
    case .level: "level"
    case .energy: "energy"
    case .missions: "missions"
    case .milestone: "milestone"
    case .certificate: "certificate"
    case .chapter: "chapter"
    }
  }

  /// The one sound a story screen plays when Continue first opens it. The showdown plays its own.
  var sound: SoundCue? {
    switch self {
    case .done: .done
    case .duelOutcome: nil
    case .level, .chapter: .level
    case .energy: .mission
    case .missions(let beat): beat.isEveryMissionDone ? .level : .mission
    case .milestone, .certificate: .fanfare
    }
  }
}

extension StoryBeat: Decodable {
  private enum KindKey: String, CodingKey {
    case kind
  }

  init(from decoder: any Decoder) throws {
    let kind = try decoder.container(keyedBy: KindKey.self).decode(String.self, forKey: .kind)

    switch kind {
    case "done": self = .done(try Done(from: decoder))
    case "duelOutcome": self = .duelOutcome(try DuelOutcome(from: decoder))
    case "level": self = .level(try Level(from: decoder))
    case "energy": self = .energy(try Energy(from: decoder))
    case "missions": self = .missions(try Missions(from: decoder))
    case "milestone": self = .milestone(try MilestoneBeat(from: decoder))
    case "certificate": self = .certificate(try CertificateBeat(from: decoder))
    case "chapter": self = .chapter(try Chapter(from: decoder))
    default:
      throw DecodingError.dataCorruptedError(
        forKey: .kind, in: try decoder.container(keyedBy: KindKey.self),
        debugDescription: "A beat this app doesn't draw")
    }
  }
}

/// One item of a list that keeps the ones it can read.
private struct Lossy<Value: Decodable>: Decodable {
  let value: Value?

  init(from decoder: any Decoder) throws {
    value = try? Value(from: decoder)
  }
}

/// Core's `StudyCompletionStory`; a beat a newer server adds that this app can't draw is left out.
struct CompletionStory: Decodable, Hashable, Sendable {
  let beats: [StoryBeat]

  private enum CodingKeys: String, CodingKey {
    case beats
  }

  init(beats: [StoryBeat]) {
    self.beats = beats
  }

  init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)
    beats = try fields.decode([Lossy<StoryBeat>].self, forKey: .beats).compactMap(\.value)
  }

  /// A story as the generated client decodes it; nil when it can't be read.
  init?(_ story: some Encodable) {
    guard let decoded = try? StudyJSON.recode(story, as: CompletionStory.self) else {
      return nil
    }

    self = decoded
  }

  /// The beats that get a screen, in the order they show: a new belt's screen already says its
  /// first level, so that level gets none of its own.
  var shownBeats: [StoryBeat] {
    StoryBeat.shown(beats)
  }
}

extension StoryBeat {
  static func shown(_ beats: [StoryBeat]) -> [StoryBeat] {
    let belts = Set(
      beats.compactMap { beat -> String? in
        if case .milestone(let milestone) = beat, milestone.milestoneKind == "belt" {
          return milestone.key
        }
        return nil
      })

    return beats.filter { beat in
      if case .level(let level) = beat { return !belts.contains(level.color) }
      return true
    }
  }

  /// What a result with a page of its own (a mock's report, a call's stars, a test's score) earned,
  /// read from the fields it carries, in the story's order: level, Energy, missions, milestone,
  /// certificates, chapter.
  static func earned(
    from day: DayResult?, chapter: (id: String, title: String)? = nil, id: String
  ) -> [StoryBeat] {
    var beats: [StoryBeat] = []

    if let level = day?.reached?.level {
      beats.append(
        .level(
          Level(
            id: "level:\(id)", brainPower: level.brainPower, color: level.color,
            level: level.level)))
    }

    if let energy = day?.reached?.energy {
      beats.append(.energy(Energy(id: "energy:\(id)", reached: energy)))
    }

    if let missions = day?.missionMoment, !missions.completed.isEmpty || missions.fullMeal.paid {
      beats.append(
        .missions(
          Missions(
            id: "missions:\(id)",
            bonus: Missions.Bonus(amount: missions.fullMeal.bonus, paid: missions.fullMeal.paid),
            completed: missions.completed, offered: missions.missions)))
    }

    if let ceremony = day?.ceremony, ["belt", "buddyStage", "glasses"].contains(ceremony.kind) {
      beats.append(
        .milestone(
          MilestoneBeat(
            id: "milestone:\(ceremony.id)", key: ceremony.key, milestoneId: ceremony.id,
            milestoneKind: ceremony.kind)))
    }

    for certificate in day?.certificates ?? [] {
      beats.append(
        .certificate(
          CertificateBeat(
            id: "certificate:\(certificate.code)", certificate: certificate,
            code: certificate.code)))
    }

    if let chapter {
      beats.append(
        .chapter(
          Chapter(id: "chapter:\(id):\(chapter.id)", chapterId: chapter.id, title: chapter.title)))
    }

    return shown(beats)
  }
}
