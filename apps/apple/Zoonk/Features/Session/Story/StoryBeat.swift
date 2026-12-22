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
  /// A whole onboarding mission the task finished: one screen where the day's missions would be.
  case onboardingMission(MissionMoment)

  enum TaskKind: String, Decodable, Sendable {
    case learn, review, practice, produce, checkpoint
  }

  enum Mark: String, Decodable, Sendable {
    case right, wrong, partial, skipped
  }

  /// The stage a finished lesson moved on, and how many of its lessons were done before.
  struct LessonStage: Decodable, Hashable, Sendable {
    let before: Int
    let stage: PathStage

    private enum CodingKeys: String, CodingKey { case before }

    init(before: Int, stage: PathStage) {
      self.before = before
      self.stage = stage
    }

    init(from decoder: any Decoder) throws {
      before = try decoder.container(keyedBy: CodingKeys.self).decode(Int.self, forKey: .before)
      stage = try PathStage(from: decoder)
    }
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
    var stage: LessonStage?

    private enum CodingKeys: String, CodingKey {
      case id, brainPower, correct, total, netScore, taskKind, marks, mistakesFixed, stage
    }

    init(
      id: String, brainPower: Int, correct: Int, total: Int, netScore: Int?, taskKind: TaskKind,
      marks: [Mark]? = nil, mistakesFixed: Int? = nil, stage: LessonStage? = nil
    ) {
      self.id = id
      self.brainPower = brainPower
      self.correct = correct
      self.total = total
      self.netScore = netScore
      self.taskKind = taskKind
      self.marks = marks
      self.mistakesFixed = mistakesFixed
      self.stage = stage
    }

    /// A lesson that moved its stage on shows the stage; any other task, what it was.
    var movedStage: LessonStage? {
      guard let stage, stage.stage.lessonsDone > stage.before else { return nil }
      return stage
    }

    init(from decoder: any Decoder) throws {
      let fields = try decoder.container(keyedBy: CodingKeys.self)
      id = try fields.decode(String.self, forKey: .id)
      brainPower = try fields.decode(Int.self, forKey: .brainPower)
      correct = try fields.decode(Int.self, forKey: .correct)
      total = try fields.decode(Int.self, forKey: .total)
      netScore = try fields.decodeIfPresent(Int.self, forKey: .netScore)
      taskKind = try fields.decode(TaskKind.self, forKey: .taskKind)
      marks = try fields.decodeIfPresent([String].self, forKey: .marks)?.compactMap(Mark.init)
      mistakesFixed = try fields.decodeIfPresent(Int.self, forKey: .mistakesFixed)
      stage = try fields.decodeIfPresent(LessonStage.self, forKey: .stage)
    }
  }

  struct DuelOutcome: Decodable, Hashable, Sendable {
    /// One this version doesn't know is neither a win nor a loss, so the beat is left out.
    enum Outcome: String, Decodable, Sendable { case won, lost }

    let id: String
    let answered: Int
    let badgeId: String?
    let brainPower: Int
    let correct: Int
    let outcome: Outcome
    let passMark: Int
    let wins: Int?
    /// The stage this win completed.
    var completes: WonStage?

    var won: Bool { outcome == .won }
  }

  struct Level: Decodable, Hashable, Sendable {
    let id: String
    let brainPower: Int
    let color: ProgressBelt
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
      // Only missions this version doesn't know: a screen of them would be empty.
      guard !completed.isEmpty else { throw UnsupportedAPIEnum() }
      offered = try fields.decode([Lossy<StudyMission>].self, forKey: .offered)
        .compactMap(\.value)
    }

    var justDone: [StudyMission] {
      offered.filter { $0.isDone && completed.contains($0.kind) }
    }
  }

  struct MilestoneBeat: Decodable, Hashable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case belt, buddyStage, glasses
    }

    let id: String
    let key: String
    let milestoneId: String
    let milestoneKind: Kind
    var beltStartBrainPower: Int?
    var shownAt: Date?

    var milestone: Milestone {
      Milestone(id: milestoneId, key: key, kind: milestoneKind.rawValue)
    }
  }

  struct CertificateBeat: Decodable, Hashable, Sendable {
    let id: String
    let certificate: CertificateFacts
    let code: String
    var shownAt: Date?
  }

  /// The chapter a result finished, where the result carries no story of its block.
  struct Chapter: Hashable, Sendable {
    let id: String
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
    struct Stop: OmittableAPIContent, Hashable, Sendable {
      enum Status: String, Decodable, Sendable { case done, skipped, known }

      let kind: GoalStop.Kind
      let status: Status
    }

    let id: String
    let brainPower: Int
    let lessonsDone: Int
    /// The stop that comes next; nil when none is ready.
    let nextKind: GoalStop.Kind?
    let stops: [Stop]
    let title: String?
  }

  /// A stage of the plan completed, what its lessons earned and the stage that comes next.
  struct WonStage: Decodable, Hashable, Sendable {
    struct Next: Decodable, Hashable, Sendable {
      let lessons: Int
      let number: Int
      /// Its first chapter.
      let title: String
    }

    let brainPower: Int
    let lessonsDone: Int
    var next: Next?
    let number: Int
  }

  /// A stage of the plan completed without a fight (by a practice, a call or its last lesson),
  /// whose win has its own screen.
  struct StageWon: Decodable, Hashable, Sendable {
    let id: String
    let stage: WonStage

    private enum CodingKeys: String, CodingKey { case id }

    init(id: String, stage: WonStage) {
      self.id = id
      self.stage = stage
    }

    init(from decoder: any Decoder) throws {
      id = try decoder.container(keyedBy: CodingKeys.self).decode(String.self, forKey: .id)
      stage = try WonStage(from: decoder)
    }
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
    case .onboardingMission(let moment): "onboardingMission:\(moment.mission.rawValue)"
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
    case .onboardingMission: "onboardingMission"
    }
  }

  /// The one sound a story screen plays when Continue first opens it. The showdown plays its own.
  var sound: SoundCue? {
    switch self {
    case .done: .done
    case .duelOutcome, .nextLevel: nil
    case .level, .chapter, .block, .stageWon: .level
    case .energy, .missions, .week, .onboardingMission: .mission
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
        if case .milestone(let milestone) = beat, milestone.milestoneKind == .belt {
          return milestone.key
        }
        return nil
      })

    return beats.filter { beat in
      if case .level(let level) = beat { return !belts.contains(level.color.rawValue) }
      return true
    }
  }

  /// What a result with a page of its own (a mock's report, a call's review, a test's score) earned,
  /// read from the fields it carries, in the story's order: the week's rings, level, Energy,
  /// missions, an onboarding mission it finished, milestone, certificates, chapter, then the block or
  /// stage a call finished.
  static func earned(
    from day: DayResult?, week: Week? = nil, chapter: (id: String, title: String)? = nil,
    id: String
  ) -> [StoryBeat] {
    var beats: [StoryBeat] = week.map { [.week($0)] } ?? []

    if let level = day?.reached?.level, let color = ProgressBelt(rawValue: level.color) {
      beats.append(
        .level(
          Level(
            id: "level:\(id)", brainPower: level.brainPower, color: color,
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

    if let ceremony = day?.ceremony,
      let kind = MilestoneBeat.Kind(rawValue: ceremony.kind)
    {
      beats.append(
        .milestone(
          MilestoneBeat(
            id: "milestone:\(ceremony.id)", key: ceremony.key, milestoneId: ceremony.id,
            milestoneKind: kind)))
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
          Chapter(id: "chapter:\(id):\(chapter.id)", title: chapter.title)))
    }

    if let stage = day?.stageWon {
      beats.append(.stageWon(stage))
    } else if let block = day?.finishedBlock {
      beats.append(.block(block))
    }

    return shown(beats).telling(day?.onboardingMissions)
  }
}

extension [StoryBeat] {
  /// The onboarding missions a task finished, one screen each where the day's missions would be:
  /// after Done or the duel, the week, a level and Energy.
  func telling(_ missions: OnboardingMissions?) -> [StoryBeat] {
    let moments = missions?.moments ?? []
    guard !moments.isEmpty else { return self }

    let after =
      lastIndex { beat in
        switch beat {
        case .done, .duelOutcome, .week, .level, .energy, .missions: true
        default: false
        }
      } ?? -1
    var beats = self
    beats.insert(contentsOf: moments.map(StoryBeat.onboardingMission), at: after + 1)
    return beats
  }
}
