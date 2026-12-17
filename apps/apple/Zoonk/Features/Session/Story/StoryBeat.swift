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
  case week(Week)
  case block(Block)
  case stageWon(StageWon)
  case nextLevel(NextLevel)

  enum TaskKind: String, Decodable, Sendable {
    case learn, review, practice, produce, checkpoint
  }

  enum Mark: String, Decodable, Sendable {
    case right, wrong, partial, skipped
  }

  struct Done: Decodable, Hashable, Sendable {
    let id: String
    let brainPower: Int
    let correct: Int
    let total: Int
    let netScore: Int?
    let taskKind: TaskKind
    var marks: [Mark]?
    var mistakesFixed: Int?

    private enum CodingKeys: String, CodingKey {
      case id, brainPower, correct, total, netScore, taskKind, marks, mistakesFixed
    }

    init(
      id: String, brainPower: Int, correct: Int, total: Int, netScore: Int?, taskKind: TaskKind,
      marks: [Mark]? = nil, mistakesFixed: Int? = nil
    ) {
      self.id = id
      self.brainPower = brainPower
      self.correct = correct
      self.total = total
      self.netScore = netScore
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
    var change: Change?

    struct Change: Decodable, Hashable, Sendable {
      let before: Double
      let after: Double
    }
  }

  struct Missions: Decodable, Hashable, Sendable {
    let id: String
    let completed: [StudyMission.Kind]
    let offered: [StudyMission]

    private enum CodingKeys: String, CodingKey {
      case id, completed, offered
    }

    init(id: String, completed: [StudyMission.Kind], offered: [StudyMission]) {
      self.id = id
      self.completed = completed
      self.offered = offered
    }

    init(from decoder: any Decoder) throws {
      let fields = try decoder.container(keyedBy: CodingKeys.self)
      id = try fields.decode(String.self, forKey: .id)
      completed = try fields.decode([String].self, forKey: .completed)
        .compactMap(StudyMission.Kind.init(rawValue:))
      offered = try fields.decode([Lossy<StudyMission>].self, forKey: .offered)
        .compactMap(\.value)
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
    var beltStartBrainPower: Int?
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

  /// The chapter a result finished, where the result carries no story of its block.
  struct Chapter: Hashable, Sendable {
    let id: String
    let chapterId: String
    let title: String
  }

  /// The week's rings, once a day after the first thing finished.
  struct Week: Decodable, Hashable, Sendable {
    struct Reminder: Decodable, Hashable, Sendable {
      /// "HH:MM" in `timeZone`.
      let time: String
      let timeZone: String
    }

    let id: String
    let days: [StudiedWeek.Day]
    /// What this learner can be asked about, once.
    let reminder: Reminder?
    let today: String

    var week: StudiedWeek { StudiedWeek(days: days, today: today) }
  }

  /// A finished block of a goal's path.
  struct Block: Decodable, Hashable, Sendable {
    struct Stop: Decodable, Hashable, Sendable {
      enum Status: String, Decodable, Sendable { case done, skipped, known }

      let kind: GoalStop.Kind
      let status: Status
    }

    let id: String
    let brainPower: Int
    /// The chapter the block finished; nil while it has lessons left.
    let chapterId: String?
    let lessonsDone: Int
    /// The stop that comes next; nil when none is ready.
    let nextKind: GoalStop.Kind?
    let stops: [Stop]
    let title: String?
  }

  /// A stage of the plan completed without a fight, whose win has its own screen.
  struct StageWon: Decodable, Hashable, Sendable {
    let id: String
    let brainPower: Int
    let lessonsDone: Int
    let number: Int
  }

  struct NextLevel: Decodable, Hashable, Sendable {
    let id: String
    let offer: NextLevelOffer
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
    case .week(let beat): beat.id
    case .block(let beat): beat.id
    case .stageWon(let beat): beat.id
    case .nextLevel(let beat): beat.id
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
    case .week: "week"
    case .block: "block"
    case .stageWon: "stageWon"
    case .nextLevel: "nextLevel"
    }
  }

  /// The one sound a story screen plays when Continue first opens it. The showdown plays its own.
  var sound: SoundCue? {
    switch self {
    case .done: .done
    case .duelOutcome, .nextLevel: nil
    case .level, .chapter, .block, .stageWon: .level
    case .energy, .missions, .week: .mission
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
    case "week": self = .week(try Week(from: decoder))
    case "block": self = .block(try Block(from: decoder))
    case "stageWon": self = .stageWon(try StageWon(from: decoder))
    case "nextLevel": self = .nextLevel(try NextLevel(from: decoder))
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
  /// read from the fields it carries, in the story's order: the week's rings, level, Energy,
  /// missions, milestone, certificates, chapter, then the block or stage a call finished.
  static func earned(
    from day: DayResult?, week: Week? = nil, chapter: (id: String, title: String)? = nil,
    id: String
  ) -> [StoryBeat] {
    var beats: [StoryBeat] = week.map { [.week($0)] } ?? []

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

    if let missions = day?.missionMoment, !missions.completed.isEmpty {
      beats.append(
        .missions(
          Missions(
            id: "missions:\(id)", completed: missions.completed, offered: missions.missions)))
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

    if let stage = day?.stageWon {
      beats.append(.stageWon(stage))
    } else if let block = day?.finishedBlock {
      beats.append(.block(block))
    }

    return shown(beats)
  }
}
