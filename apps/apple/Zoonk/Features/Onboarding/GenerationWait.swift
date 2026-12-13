import SwiftUI

/// Steps map to phases the way `packages/learn/src/generation/generation-kinds.ts` maps them, with
/// each phase's usual duration and the lines main's `use-generation-copy.ts` shows while it runs.
struct GenerationWait: Equatable, Sendable {
  enum Kind: Sendable {
    case understanding
    case curriculum
    /// Today's wait for a goal's plan: the goal's run until its plan saves the first lessons.
    case firstLesson
    /// The goal's run while placement waits for its questions.
    case placement
    case placementQuestions
    case explanation
    case levelTestBank
    case lesson
    case challenge
    /// The run writing the paper of a mock the learner waits to start.
    case mockPaper
  }

  enum PhaseState: Equatable, Sendable {
    case waiting
    case working
    case done
  }

  /// Main's `NumberedLines`: "Writing screen 3…", with a check after every second one.
  struct NumberedLines: Equatable, Sendable {
    enum Line: Equatable, Sendable {
      case lessonScreen
      case explanationScreen
    }

    let count: Int
    let line: Line
  }

  struct Phase: Equatable, Identifiable, Sendable {
    let id: String
    let label: LocalizedStringResource
    /// Shown only once one of its steps is reported: runs skip it when it doesn't apply.
    let isOptional: Bool
    /// Runs at the same time as the phase before it, so each finishes on its own steps.
    var runsAlongside = false
    /// Its usual duration on real runs, which weighs it in the bar.
    let seconds: Double
    /// What it's doing, one line every few seconds while it runs.
    var lines: [LocalizedStringResource] = []
    var numbered: NumberedLines?
    var state = PhaseState.waiting
    var isReported = false
    var skillName: String?
    /// The server's times, so a phase's clock reads the same after a reconnection replays its steps.
    var startedAt: Date?
    var endedAt: Date?
  }

  /// A learn goal's first lesson, which its plan's run writes before the plan.
  struct FirstLesson: Equatable, Sendable {
    let id: String
    let title: String
    var isReady: Bool
    /// The learner finished it, which only the onboarding read knows: it's not offered again.
    var isDone = false
    var isStopped = false
    /// The server's times, as each phase keeps them.
    var startedAt: Date?
    var endedAt: Date?
  }

  /// Main's `useAnimatedProgress`: between reports the share drifts toward the end of the running
  /// phases, from when their stage started or from where it was shown when the last report moved it.
  private struct Drift: Equatable {
    var base: Double
    var movedAt: Date
    var share: Double
    var target: Double
    /// The running stage's start, as the run reported it, put on this device's clock as it's drawn.
    var stageStart: Date?
  }

  let kind: Kind
  private(set) var phases: [Phase]
  private(set) var isDone = false
  private(set) var firstLesson: FirstLesson?
  /// This device's clock minus the server's, as the stream's connection said.
  private(set) var clockOffset: TimeInterval?
  private var completedSteps: Set<String> = []
  private var drift: Drift

  init(kind: Kind, since: Date = .now) {
    self.kind = kind
    phases = Self.phases(for: kind)
    drift = Drift(base: 0, movedAt: since, share: 0, target: 0)
  }

  var started: GenerationWait {
    var wait = self

    if wait.phases.allSatisfy({ $0.state == .waiting }), !wait.phases.isEmpty {
      wait.moving(at: wait.drift.movedAt) { $0.phases[0].state = .working }
    }

    return wait
  }

  /// Every phase done, for a wait whose result is already there.
  var finished: GenerationWait {
    var wait = self

    if !wait.isDone {
      wait.finish(at: nil)
    }

    return wait
  }

  /// What the onboarding read says of lesson 1 outranks the stream, which replays its old steps after
  /// a reconnect: a lesson either side calls ready is ready, and one the read calls done is done.
  func firstLesson(read: FirstLesson?, readGenerationID: String? = nil, generationID: String? = nil)
    -> FirstLesson?
  {
    var read = read
    if let generationID, generationID != readGenerationID, read?.isStopped == true {
      read?.isStopped = false
    }
    guard let live = firstLesson else {
      return read
    }

    guard let read, read.id == live.id else {
      return live
    }

    var merged = live
    merged.isReady = live.isReady || read.isReady || live.isDone || read.isDone
    merged.isDone = live.isDone || read.isDone
    merged.isStopped = !merged.isReady && read.isStopped
    return merged
  }

  var visiblePhases: [Phase] {
    phases.filter { !$0.isOptional || $0.isReported }
  }

  /// Main's `getPhaseProgress`: the share of the usual time the finished phases take, and where it
  /// gets once the running ones finish, which the bar drifts toward.
  var progress: (share: Double, target: Double, runningSeconds: Double?) {
    let shown = visiblePhases
    let total = shown.reduce(0) { $0 + $1.seconds }

    guard !isDone, total > 0 else {
      return (1, 1, nil)
    }

    let done = shown.filter { $0.state == .done }.reduce(0) { $0 + $1.seconds }
    let running = shown.filter { $0.state == .working }.map(\.seconds)

    return (done / total, (done + running.reduce(0, +)) / total, running.max())
  }

  /// How long a run usually takes, from its phases' usual durations: a phase only some runs have,
  /// such as a challenge's fix, isn't usual.
  static func usualSeconds(_ kind: Kind) -> Double {
    phases(for: kind).filter { !$0.isOptional }.reduce(0) { $0 + $1.seconds }
  }

  /// Estimates are never the finish line: only the end of the work fills the bar.
  private static let driftCap = 0.97
  private static let driftSeconds = 30.0

  /// The share every bar and ring of this wait shows at `date`: never full before the work is, and
  /// never back unless the run started over.
  func shownShare(at date: Date) -> Double {
    isDone ? 1 : shownShare(drift, at: date)
  }

  private func shownShare(_ drift: Drift, at date: Date) -> Double {
    let ceiling = min(drift.target, Self.driftCap)

    guard drift.base < ceiling else {
      return max(drift.base, drift.share)
    }

    let since =
      drift.stageStart.map { min($0 + (clockOffset ?? 0), drift.movedAt) } ?? drift.movedAt
    let constant = (progress.runningSeconds ?? Self.driftSeconds) / 2
    let elapsed = max(0, date.timeIntervalSince(since).rounded(.down))
    let drifted = drift.base + (ceiling - drift.base) * (1 - exp(-elapsed / constant))
    return max(drifted, drift.share)
  }

  /// When the running stage's first phase started, as the run reported it.
  private var runningSince: Date? {
    phases.filter { $0.state == .working }.compactMap(\.startedAt).min()
  }

  /// A report that moves the progress drifts from when its stage started, so a wait opened partway
  /// through goes on from there, or on from what was shown when it came if that's further along.
  private mutating func moving(at date: Date, _ change: (inout GenerationWait) -> Void) {
    let shown = shownShare(at: date)
    change(&self)
    let progress = self.progress

    guard progress.share != drift.share || progress.target != drift.target else {
      return
    }

    let restarted = progress.share < drift.share
    let fromStart = Drift(
      base: progress.share, movedAt: date, share: progress.share, target: progress.target,
      stageStart: runningSince)

    drift =
      restarted || shownShare(fromStart, at: date) >= shown
      ? fromStart
      : Drift(
        base: max(shown, progress.share), movedAt: date, share: progress.share,
        target: progress.target)
  }

  mutating func apply(_ event: GenerationEvent, receivedAt: Date = .now) {
    if let offset = event.clockOffset {
      clockOffset = offset
    }

    recordFirstLesson(event)

    guard let place = Self.places(for: kind)[event.step] else {
      return
    }

    moving(at: receivedAt) { $0.applyPlace(place, of: event) }
  }

  /// The run reports lesson 1 once as it's picked and once as it's ready, before or after the plan.
  private mutating func recordFirstLesson(_ event: GenerationEvent) {
    switch event.step {
    case "writeFirstLesson":
      guard let id = event.lessonID, let title = event.lessonTitle else {
        return
      }

      let known = firstLesson?.id == id ? firstLesson : nil
      firstLesson = FirstLesson(
        id: id, title: title, isReady: known?.isReady ?? false,
        startedAt: known?.startedAt ?? event.at, endedAt: known?.endedAt)
    case "firstLessonReady":
      guard var lesson = firstLesson, lesson.id == event.lessonID else {
        return
      }

      lesson.isReady = true
      lesson.endedAt = lesson.endedAt ?? event.at
      firstLesson = lesson
    default:
      break
    }
  }

  private mutating func applyPlace(_ place: Place, of event: GenerationEvent) {
    let at = event.at

    switch place {
    case .done:
      if event.status == "completed" || event.status == "started" {
        finish(at: at)
      }
    case .phase(let id):
      guard let index = phases.firstIndex(where: { $0.id == id }) else {
        return
      }

      let stage = stage(of: index)

      // Earlier stages are done once a later one reports, and a stage's phases run together.
      for earlier in phases.indices
      where earlier < stage.lowerBound && phases[earlier].state != .done {
        end(earlier, at: at)
      }

      start(stage, at: at)

      phases[index].isReported = true
      phases[index].skillName = event.skillName ?? phases[index].skillName

      // A challenge's redraft reports its steps again: the step's first completion keeps its time.
      if event.status == "completed", completedSteps.insert(event.step).inserted,
        Self.steps(of: id, kind: kind).isSubset(of: completedSteps)
      {
        // A step that finishes after the wait moved on still ends its phase then.
        phases[index].endedAt = [phases[index].endedAt, at].compactMap(\.self).max()
        end(index, at: at)
        startNextStage(after: stage, at: at)
      }

      // Today builds the first day once the plan is saved, while the outlines go on.
      if event.status == "completed",
        ([.curriculum, .firstLesson].contains(kind) && event.step == "createPlan")
          || (kind == .explanation && event.step == "writeExplanation")
      {
        finish(at: at)
      }
    }
  }

  /// A stage starts when the one before it finished, so the clocks run on from each other.
  private mutating func start(_ stage: Range<Int>, at: Date?) {
    let previous = stage.lowerBound > 0 ? self.stage(of: stage.lowerBound - 1) : nil
    let startedAt = previous.flatMap { phases[$0].compactMap(\.endedAt).max() } ?? at

    for index in stage where phases[index].state != .done {
      phases[index].state = .working
      phases[index].startedAt = phases[index].startedAt ?? startedAt
    }
  }

  /// As main's wait does, the next stage runs once every phase of this one finished.
  private mutating func startNextStage(after stage: Range<Int>, at: Date?) {
    guard stage.upperBound < phases.endIndex,
      phases[stage].allSatisfy({ $0.state == .done })
    else {
      return
    }

    start(self.stage(of: stage.upperBound), at: at)
  }

  private mutating func end(_ index: Int, at: Date?) {
    phases[index].state = .done
    phases[index].startedAt = phases[index].startedAt ?? at
    phases[index].endedAt = phases[index].endedAt ?? at
  }

  private mutating func finish(at: Date?) {
    isDone = true

    for index in phases.indices {
      if phases[index].state == .working {
        phases[index].endedAt = phases[index].endedAt ?? at
      }

      phases[index].state = .done
    }
  }

  /// The phases that run at the same time as the one at `index`, itself included.
  private func stage(of index: Int) -> Range<Int> {
    let start = phases[...index].lastIndex { !$0.runsAlongside } ?? 0
    let end = phases[(index + 1)...].firstIndex { !$0.runsAlongside } ?? phases.endIndex
    return start..<end
  }

  private enum Place: Equatable {
    case phase(String)
    case done
  }

  private static func steps(of phase: String, kind: Kind) -> Set<String> {
    Set(places(for: kind).filter { $0.value == .phase(phase) }.keys)
  }

  private static func places(for kind: Kind) -> [String: Place] {
    switch kind {
    case .understanding:
      ["readGoal": .phase("read"), "findExamDates": .phase("dates"), "understandingReady": .done]
    case .curriculum:
      [
        "understandGoal": .phase("goal"), "readExamNotice": .phase("notice"),
        "buildSkillGraph": .phase("skills"), "saveSkills": .phase("plan"),
        "createPlan": .phase("plan"), "preparePlacement": .phase("plan"), "goalReady": .done,
        "outlineCourses": .done, "prepareFirstLessons": .done,
      ]
    case .firstLesson:
      [
        "understandGoal": .phase("goal"), "readExamNotice": .phase("notice"),
        "buildSkillGraph": .phase("skills"), "saveSkills": .phase("day"),
        "createPlan": .phase("day"), "preparePlacement": .phase("day"), "goalReady": .done,
        "outlineCourses": .done, "prepareFirstLessons": .done,
      ]
    case .placement:
      [
        "understandGoal": .phase("goal"), "readExamNotice": .phase("notice"),
        "buildSkillGraph": .phase("skills"), "saveSkills": .phase("questions"),
        "createPlan": .phase("questions"), "preparePlacement": .phase("questions"),
        "outlineCourses": .phase("questions"), "prepareFirstLessons": .phase("questions"),
        "goalReady": .done,
      ]
    case .placementQuestions:
      ["preparePlacement": .phase("questions")]
    case .explanation:
      [
        "classifyQuestion": .phase("read"), "findExplanation": .phase("find"),
        "writeExplanation": .phase("write"), "explanationReady": .done,
      ]
    case .levelTestBank:
      ["writeLevelTestBank": .phase("bank"), "levelTestBankReady": .done]
    case .lesson:
      [
        "planLesson": .phase("plan"), "writeLesson": .phase("write"), "markLesson": .phase("mark"),
        "drawPictures": .phase("draw"), "lessonReady": .done,
      ]
    case .challenge:
      [
        "planChallenge": .phase("plan"), "writeChallenge": .phase("write"),
        "reviewChallenge": .phase("write"), "fixChallenge": .phase("fix"),
        "recheckChallenge": .phase("fix"), "redraftChallenge": .phase("fix"),
        "lessonReady": .done,
      ]
    case .mockPaper:
      [
        "writeMockTexts": .phase("texts"), "writeMockQuestions": .phase("questions"),
        "recordMockListening": .phase("listening"), "mockPaperReady": .done,
      ]
    }
  }

  /// The goal's run reads the goal, maybe its material, then maps its skills, for every wait on it.
  private static let goalPhases: [Phase] = [
    Phase(
      id: "goal",
      label: LocalizedStringResource(
        "Reading your goal", table: "Onboarding",
        comment: "A step of the wait while a plan is built"),
      isOptional: false, seconds: 8,
      lines: [
        LocalizedStringResource(
          "Reading your answers…", table: "Onboarding",
          comment: "What the wait is doing while a plan is built"),
        LocalizedStringResource(
          "Deciding how deep to go…", table: "Onboarding",
          comment: "What the wait is doing while a plan is built"),
      ]),
    Phase(
      id: "notice",
      label: LocalizedStringResource(
        "Reading your material", table: "Onboarding",
        comment: "A step of the wait while a plan is built from the learner's own material"),
      isOptional: true, seconds: 15,
      lines: [
        LocalizedStringResource(
          "Finding the topics it covers…", table: "Onboarding",
          comment: "What the wait is doing while it reads the learner's own material"),
        LocalizedStringResource(
          "Putting them in the order it teaches…", table: "Onboarding",
          comment: "What the wait is doing while it reads the learner's own material"),
      ]),
    Phase(
      id: "skills",
      label: LocalizedStringResource(
        "Choosing what to learn", table: "Onboarding",
        comment: "A step of the wait while a plan is built"),
      isOptional: false, seconds: 60,
      lines: [
        LocalizedStringResource(
          "Listing what your goal asks for…", table: "Onboarding",
          comment: "What the wait is doing while a plan is built"),
        LocalizedStringResource(
          "Putting the skills in order…", table: "Onboarding",
          comment: "What the wait is doing while a plan is built"),
        LocalizedStringResource(
          "Checking nothing important is missing…", table: "Onboarding",
          comment: "What the wait is doing while a plan is built"),
      ]),
  ]

  private static func phases(for kind: Kind) -> [Phase] {
    switch kind {
    case .mockPaper:
      // Main's `mockPaper` kind, where its durations come from.
      [
        Phase(
          id: "texts",
          label: LocalizedStringResource(
            "Writing the texts", table: "Mock",
            comment:
              "A step while we prepare a mock exam: writing the passages, cases and charts that several of its questions are about."
          ),
          isOptional: true, seconds: 40),
        Phase(
          id: "questions",
          label: LocalizedStringResource("Writing the questions", table: "Mock"),
          isOptional: false, seconds: 200),
        Phase(
          id: "listening",
          label: LocalizedStringResource("Recording the listening", table: "Mock"),
          isOptional: true, seconds: 120),
      ]
    case .understanding:
      [
        Phase(
          id: "read",
          label: LocalizedStringResource(
            "Reading your goal", table: "Onboarding",
            comment: "A step of the wait while a typed goal is read"),
          isOptional: false, seconds: 8,
          lines: [
            LocalizedStringResource(
              "Reading what you wrote…", table: "Onboarding",
              comment: "What the wait is doing while a typed goal is read"),
            LocalizedStringResource(
              "Working out what you want to reach…", table: "Onboarding",
              comment: "What the wait is doing while a typed goal is read"),
            LocalizedStringResource(
              "Checking if it's an exam, a language or a subject…", table: "Onboarding",
              comment: "What the wait is doing while a typed goal is read"),
          ]),
        Phase(
          id: "dates",
          label: LocalizedStringResource(
            "Checking the exam dates", table: "Onboarding",
            comment: "A step of the wait while a typed goal is read, when it's an exam"),
          isOptional: true, seconds: 12,
          lines: [
            LocalizedStringResource(
              "Looking up the exam calendar…", table: "Onboarding",
              comment: "What the wait is doing while it checks an exam's dates"),
            LocalizedStringResource(
              "Finding the dates for your year…", table: "Onboarding",
              comment: "What the wait is doing while it checks an exam's dates"),
          ]),
      ]
    case .curriculum:
      goalPhases + [
        Phase(
          id: "plan",
          label: LocalizedStringResource(
            "Putting your lessons in order", table: "Onboarding",
            comment: "A step of the wait while a plan is built"),
          isOptional: false, seconds: 15,
          lines: [
            LocalizedStringResource(
              "Finding lessons for your goal…", table: "Onboarding",
              comment: "What the wait is doing while a plan is built"),
            LocalizedStringResource(
              "Ordering the skills so each builds on the last…", table: "Onboarding",
              comment: "What the wait is doing while a plan is built"),
            LocalizedStringResource(
              "Saving your plan…", table: "Onboarding",
              comment: "What the wait is doing while a plan is built"),
          ])
      ]
    case .firstLesson:
      goalPhases + [
        Phase(
          id: "day",
          label: LocalizedStringResource(
            "Planning your first lessons", table: "Onboarding",
            comment: "A step of the wait on Today while a goal's plan is built"),
          isOptional: false, seconds: 15,
          lines: [
            LocalizedStringResource(
              "Finding lessons for your goal…", table: "Onboarding",
              comment: "What the wait is doing while a plan is built"),
            LocalizedStringResource(
              "Choosing where to start…", table: "Onboarding",
              comment: "What the wait is doing on Today while a goal's plan is built"),
          ])
      ]
    case .placement:
      goalPhases + phases(for: .placementQuestions)
    case .placementQuestions:
      [
        Phase(
          id: "questions",
          label: LocalizedStringResource(
            "Writing your questions", table: "Onboarding",
            comment: "A step of the wait while placement's questions are written"),
          isOptional: false, seconds: 40,
          lines: [
            LocalizedStringResource(
              "Picking the skills to ask about…", table: "Onboarding",
              comment: "What the wait is doing while placement's questions are written")
          ])
      ]
    case .explanation:
      [
        Phase(
          id: "read",
          label: LocalizedStringResource(
            "Reading your question", table: "Onboarding",
            comment: "A step of the wait while a quick explanation is written"),
          isOptional: false, seconds: 2,
          lines: [
            LocalizedStringResource(
              "Reading your question…", table: "Onboarding",
              comment: "What the wait is doing while a quick explanation is written")
          ]),
        Phase(
          id: "find",
          label: LocalizedStringResource(
            "Checking if someone asked it before", table: "Onboarding",
            comment: "A step of the wait while a quick explanation is written"),
          isOptional: false, seconds: 2,
          lines: [
            LocalizedStringResource(
              "Looking for a matching explanation…", table: "Onboarding",
              comment: "What the wait is doing while a quick explanation is written")
          ]),
        Phase(
          id: "write",
          label: LocalizedStringResource(
            "Writing about 5 short screens", table: "Onboarding",
            comment: "A step of the wait while a quick explanation is written"),
          isOptional: false, seconds: 12,
          numbered: NumberedLines(count: 5, line: .explanationScreen)),
      ]
    case .levelTestBank:
      [
        Phase(
          id: "bank",
          label: LocalizedStringResource(
            "Getting the questions ready", table: "Onboarding",
            comment: "The step of the wait while a language's level test questions are written"),
          isOptional: false, seconds: 60,
          lines: [
            LocalizedStringResource(
              "Choosing texts from beginner to advanced…", table: "Onboarding",
              comment: "What the wait is doing while a language's level test questions are written"
            ),
            LocalizedStringResource(
              "Writing the reading questions…", table: "Onboarding",
              comment: "What the wait is doing while a language's level test questions are written"
            ),
            LocalizedStringResource(
              "Writing the listening questions…", table: "Onboarding",
              comment: "What the wait is doing while a language's level test questions are written"
            ),
            LocalizedStringResource(
              "Checking each question has one right answer…", table: "Onboarding",
              comment: "What the wait is doing while a language's level test questions are written"
            ),
          ])
      ]
    case .lesson:
      [
        Phase(
          id: "plan",
          label: LocalizedStringResource(
            "Planning the lesson", table: "Player"),
          isOptional: false, seconds: 40,
          lines: [
            LocalizedStringResource(
              "Choosing what to cover…", table: "Player"),
            LocalizedStringResource(
              "Picking the best way to explain it…", table: "Player",
              comment: "Zoonk at work on a lesson. \"It\" is the lesson's topic."),
          ]),
        Phase(
          id: "write",
          label: LocalizedStringResource(
            "Writing the lesson", table: "Player"),
          isOptional: false, seconds: 50,
          numbered: NumberedLines(count: 6, line: .lessonScreen)),
        Phase(
          id: "mark",
          label: LocalizedStringResource(
            "Highlighting the key ideas", table: "Player",
            comment:
              "A step Zoonk shows while it prepares a lesson, saying what it is doing, like \"Planning the lesson\" and \"Writing the lesson\" before it. \"Ideas\" are the lesson map's ideas, as in \"Idea 2 of 4\"."
          ),
          isOptional: false, seconds: 10,
          lines: [
            LocalizedStringResource(
              "Underlining what matters most…", table: "Player"),
            LocalizedStringResource(
              "Matching each screen to its idea…", table: "Player",
              comment:
                "Zoonk at work on a lesson. \"Idea\" is one of the lesson map's ideas, as in \"Idea 2 of 4\"."
            ),
          ]),
        Phase(
          id: "draw",
          label: LocalizedStringResource(
            "Drawing the pictures", table: "Player",
            comment:
              "A step Zoonk shows while it prepares a lesson, saying what it is doing, like \"Planning the lesson\" and \"Writing the lesson\" before it."
          ),
          isOptional: false, runsAlongside: true, seconds: 45,
          lines: [
            LocalizedStringResource(
              "Drawing what each screen describes…", table: "Player"),
            LocalizedStringResource(
              "Drawing an icon for each idea…", table: "Player",
              comment:
                "Zoonk at work on a lesson. \"Idea\" is one of the lesson map's ideas, as in \"Idea 2 of 4\"."
            ),
          ]),
      ]
    case .challenge:
      [
        Phase(
          id: "plan",
          label: LocalizedStringResource(
            "Planning the challenge", table: "Player"),
          isOptional: false, seconds: 75,
          lines: [
            LocalizedStringResource(
              "Picking the situation…", table: "Player"),
            LocalizedStringResource(
              "Mapping the choices you'll face…", table: "Player"),
          ]),
        Phase(
          id: "write",
          label: LocalizedStringResource(
            "Writing the challenge", table: "Player"),
          isOptional: false, seconds: 50,
          lines: [
            LocalizedStringResource(
              "Writing what each choice leads to…", table: "Player"),
            LocalizedStringResource(
              "Checking every path…", table: "Player"),
          ]),
        Phase(
          id: "fix",
          label: LocalizedStringResource(
            "Fixing what the check found", table: "Player",
            comment:
              "A step Zoonk shows while it prepares a challenge, after \"Writing the challenge\": its check found a problem, so Zoonk fixes it and checks the challenge again."
          ),
          isOptional: true, seconds: 25,
          lines: [
            LocalizedStringResource(
              "Rewriting the parts that didn't add up…", table: "Player"),
            LocalizedStringResource(
              "Checking every path…", table: "Player"),
          ]),
      ]
    }
  }
}

extension GenerationWait.Phase {
  /// Main's `getDetailLine`: the lines in order, then the numbered ones, then the lines again.
  func detailLine(tick: Int) -> LocalizedStringResource? {
    var sequence = lines
    var loop = lines

    if let numbered {
      let review = numbered.review

      for number in 1...max(numbered.count, 1) {
        sequence.append(numbered.text(number))

        if number.isMultiple(of: 2), number < numbered.count {
          sequence.append(review)
        }
      }

      loop.append(review)
    }

    if tick < sequence.count {
      return sequence[tick]
    }

    return loop.isEmpty ? nil : loop[(tick - sequence.count) % loop.count]
  }
}

extension GenerationWait.NumberedLines {
  fileprivate func text(_ number: Int) -> LocalizedStringResource {
    switch line {
    case .lessonScreen:
      LocalizedStringResource(
        "Writing screen \(number)…", table: "Player",
        locale: .appLanguage,
        comment: "What the wait is doing while a lesson is written: the screen it's on")
    case .explanationScreen:
      LocalizedStringResource(
        "Writing screen \(number)…", table: "Onboarding",
        locale: .appLanguage,
        comment: "What the wait is doing while a quick explanation is written: the screen it's on")
    }
  }

  fileprivate var review: LocalizedStringResource {
    switch line {
    case .lessonScreen:
      LocalizedStringResource(
        "Checking the answers…", table: "Player")
    case .explanationScreen:
      LocalizedStringResource(
        "Checking the facts…", table: "Onboarding",
        comment: "What the wait is doing between screens while a quick explanation is written")
    }
  }
}

enum GenerationFailure: Equatable, Sendable {
  case notStarted
  case connection
  case generation

  /// The run won't finish, so its wait is over; a lost connection may still finish.
  var endsWait: Bool {
    self != .connection
  }
}

/// A run as a wait shows it, and what it reported on the side.
struct FollowedRun {
  var id: String? = nil
  var ended = false
  let wait: GenerationWait
  let failure: GenerationFailure?
  /// The goal's warm-up deck, once the run reported it.
  let warmUpID: String?
  let isRestarting: Bool
  /// Nil when nothing can be done about the failure.
  let retry: (() -> Void)?

  /// Stopped or never started, not just a lost stream: the work needs starting again.
  var isStopped: Bool {
    failure == .generation || failure == .notStarted
  }

  /// The phase running now, said once it changes.
  var workingLabel: String? {
    guard failure == nil, let phase = wait.visiblePhases.first(where: { $0.state == .working })
    else {
      return nil
    }

    return String(localized: phase.label)
  }
}

/// Follows a run for a wait. It never gives up silently: no run, a lost stream or a stopped run
/// each say so, with the way out.
struct GenerationFollower<Content: View>: View {
  let generationID: String?
  let kind: GenerationWait.Kind
  var namespace: String?
  /// Asks for the run's id while the caller doesn't have it: a run saves it a few seconds after it starts.
  var readGenerationID: (() async -> String?)?
  /// A POST the learner's tap makes; nil when there's nothing left to write. Without it, a stopped
  /// run is the caller's to read.
  var restart: (() async throws -> String?)?
  /// False while the result isn't there, which shows as lost updates.
  let readResult: () async -> Bool
  /// For a caller that waits for the whole run too: the wait follows the run past `readResult` and
  /// calls this once it ends.
  var onRunEnd: (() -> Void)?
  @ViewBuilder let content: (FollowedRun) -> Content

  @Environment(OnboardingStore.self) private var onboarding
  @State private var wait: GenerationWait?
  /// Kept through reconnections, which read the run's events from the start again.
  @State private var warmUpID: String?
  @State private var failure: GenerationFailure?
  @State private var followedID: String?
  /// Counts reconnections, so following the same run again opens its stream again.
  @State private var connection = 0
  @State private var isRestarting = false

  private struct Following: Equatable {
    let id: String?
    let connection: Int
  }

  @State private var hasEnded = false

  var body: some View {
    let runID = followedID ?? generationID
    let run = FollowedRun(
      id: runID, ended: hasEnded, wait: wait ?? GenerationWait(kind: kind).started,
      failure: failure,
      warmUpID: warmUpID,
      isRestarting: isRestarting,
      retry: failure.flatMap { failure -> (() -> Void)? in
        failure == .connection || restart != nil ? { retry(failure) } : nil
      })

    content(run)
      .announcesStatus(run.workingLabel)
      .taskThroughPush(id: Following(id: runID, connection: connection)) {
        hasEnded = false
        failure = nil

        if let runID {
          let ending = await follow(runID)

          // A cancelled iteration ends like a finished stream: the wait went away or follows again.
          guard !Task.isCancelled else {
            return
          }

          await finish(ending)
        } else {
          await readMissingID()
        }
      }
  }

  private enum Ending {
    case ready
    /// Followed to its end, its result read on the way.
    case ended
    case stopped
    /// The stream broke and gave up reconnecting: the run may still be working.
    case lost
  }

  private func follow(_ id: String) async -> Ending {
    var current = GenerationWait(kind: kind).started
    wait = current

    do {
      for try await event in onboarding.events(generationID: id, namespace: namespace) {
        if let deckID = event.warmUpID {
          warmUpID = deckID
          onboarding.found(deckID: deckID, generationID: id)
        }

        let wasDone = current.isDone
        current.apply(event)
        wait = current

        if current.isDone, !wasDone {
          if onRunEnd == nil && current.firstLesson?.isReady != false {
            return .ready
          }

          await read()
        }
      }

      return current.isDone ? .ended : .ready
    } catch is GenerationStopped {
      return .stopped
    } catch {
      return .lost
    }
  }

  private func finish(_ ending: Ending) async {
    switch ending {
    case .lost: break
    default: hasEnded = true
    }
    switch ending {
    case .ready:
      await read()
    case .ended:
      onRunEnd?()
    case .stopped where restart != nil:
      failure = .generation
    case .stopped:
      await read()
    case .lost:
      failure = .connection
    }
  }

  private func read() async {
    if await !readResult(), !Task.isCancelled {
      failure = .connection
    }
  }

  private func readMissingID() async {
    guard let readGenerationID else {
      return
    }

    // Mock papers can be owed while another paper is writing; the lookup ends that wait.
    var attempts = 0
    while !Task.isCancelled && (kind == .mockPaper || attempts < 22) {
      attempts += 1

      if let id = await readGenerationID() {
        followedID = id
        return
      }

      do {
        try await Task.sleep(for: .seconds(2))
      } catch {
        return
      }
    }

    if !Task.isCancelled, restart != nil {
      failure = .notStarted
    }
  }

  private func retry(_ failure: GenerationFailure) {
    guard failure != .connection, let restart else {
      connection += 1
      return
    }

    isRestarting = true

    Task {
      defer { isRestarting = false }

      do {
        guard let id = try await restart() else {
          self.failure = nil
          await read()
          return
        }

        followedID = id
        connection += 1
      } catch is CancellationError {
      } catch {
        self.failure = .notStarted
      }
    }
  }
}

/// A wait on its own: its heading and the run's timeline, for the waits that deal no quiz.
struct GenerationWaitView<Leading: View, Trailing: View>: View {
  let title: LocalizedStringResource
  let description: LocalizedStringResource
  let generationID: String?
  let kind: GenerationWait.Kind
  var readGenerationID: (() async -> String?)?
  var restart: (() async throws -> String?)?
  let readResult: () async -> Bool
  @ViewBuilder var leading: () -> Leading
  @ViewBuilder var trailing: () -> Trailing

  var body: some View {
    GenerationFollower(
      generationID: generationID, kind: kind, readGenerationID: readGenerationID,
      restart: restart, readResult: readResult
    ) { run in
      ZoonkList {
        leading()

        StepHeader(title: Text(title), description: Text(description))

        Section {
          GenerationTimeline(
            wait: run.wait, failure: run.failure, isActing: run.isRestarting, act: run.retry)
        }
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)

        trailing()
      }
    }
  }
}

extension GenerationWaitView where Trailing == EmptyView {
  init(
    title: LocalizedStringResource,
    description: LocalizedStringResource,
    generationID: String?,
    kind: GenerationWait.Kind,
    readResult: @escaping () async -> Bool,
    @ViewBuilder leading: @escaping () -> Leading
  ) {
    self.init(
      title: title, description: description, generationID: generationID, kind: kind,
      readResult: readResult, leading: leading, trailing: { EmptyView() })
  }
}

extension GenerationWaitView where Leading == EmptyView {
  init(
    title: LocalizedStringResource,
    description: LocalizedStringResource,
    generationID: String?,
    kind: GenerationWait.Kind,
    restart: (() async throws -> String?)? = nil,
    readResult: @escaping () async -> Bool,
    @ViewBuilder trailing: @escaping () -> Trailing
  ) {
    self.init(
      title: title, description: description, generationID: generationID, kind: kind,
      restart: restart, readResult: readResult, leading: { EmptyView() }, trailing: trailing)
  }
}

struct GenerationFailureSection: View {
  let failure: GenerationFailure
  var isActing = false
  let act: (() -> Void)?

  var body: some View {
    Section {
      GenerationFailureNotice(failure: failure, isActing: isActing, act: act)
    }
    .listRowBackground(Color.clear)
  }
}

/// Main's `GenerationFailureNotice`: what went wrong and its way out, in place of the wait's bar.
struct GenerationFailureNotice: View {
  let failure: GenerationFailure
  var isActing = false
  let act: (() -> Void)?

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      Image(
        systemName: failure == .connection ? "wifi.exclamationmark" : "exclamationmark.circle"
      )
      .markColumn()
      .foregroundStyle(.mutedForeground)
      .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        Text(title)
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))

        if let description {
          Text(description)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }

        if let act {
          Button(action: act) {
            action
          }
          .mainActionUnlessBarHoldsOne()
          .controlSize(.small)
          .disabled(isActing)
          .padding(.top, 8)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.horizontal, 14)
    .padding(.vertical, 12)
    .panel()
    .announcesAlert([title, description].compactMap(\.self).joinedSentences())
    .reportsShownFailure(shown)
  }

  /// A wait that lost its updates may still be working, as an offline device's may.
  private var shown: ShownFailure? {
    switch failure {
    case .generation: .preparationFailed
    case .notStarted: .preparationNotStarted
    case .connection: nil
    }
  }

  /// A run that failed and one that never started read the same: the learner's way on is the same.
  private var title: String {
    switch failure {
    case .connection:
      String(
        localized: "Connection lost", table: "Onboarding",
        comment: "A wait that stopped getting updates")
    case .generation, .notStarted:
      String(
        localized: "Something went wrong on our side", table: "Onboarding",
        comment:
          "The title of a notice over something being prepared for the learner (a lesson, a list, a map) that failed or never started. A Try again button follows."
      )
    }
  }

  private var description: String? {
    failure == .connection
      ? String(
        localized: "We stopped getting updates. It may still be working.", table: "Onboarding",
        comment: "Why a wait stopped getting updates")
      : nil
  }

  private var action: Text {
    switch failure {
    case .connection:
      Text("Reconnect", tableName: "Onboarding", comment: "Follows a run again after lost updates")
    case .generation, .notStarted:
      Text("Try again", tableName: "Onboarding", comment: "Starts a failed run again")
    }
  }
}

/// Main's `GenerationWait`: a bar split in the phases' usual times with how far it got, then each
/// phase with its clock and, while it runs, a line of what it's doing. A failure takes the bar's
/// place, and stops the clocks and lines.
struct GenerationTimeline<Header: View>: View {
  let wait: GenerationWait
  var failure: GenerationFailure?
  var isActing = false
  var act: (() -> Void)?
  /// Main's `retryInBar`: the screen's bar holds the way on, so a failure draws neither the bar nor
  /// a notice, only the steps where the run stopped.
  var retryInBar = false
  @ViewBuilder var header: Header

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      VStack(alignment: .leading, spacing: 12) {
        header

        if let failure {
          if !retryInBar {
            GenerationFailureNotice(failure: failure, isActing: isActing, act: act)
          }
        } else {
          GenerationWaitBar(wait: wait)
        }
      }

      VStack(alignment: .leading, spacing: 10) {
        ForEach(wait.visiblePhases) { phase in
          GenerationPhaseRow(
            phase: phase, status: phase.status(failure: failure),
            isFollowing: failure == nil && !wait.isDone, clockOffset: wait.clockOffset)
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

}

extension GenerationWait.Phase {
  /// A failed run stops at the phase it was in, and the phases after it are never reached; one
  /// that never started reaches none. The API never names the phase that failed, so it's marked
  /// only where the run reported a step. A lost stream may still be running.
  func status(failure: GenerationFailure?) -> GenerationPhaseRow.Status {
    switch (state, failure) {
    case (.done, _): .done
    case (.waiting, .generation?), (.waiting, .notStarted?), (.working, .notStarted?): .notReached
    case (.waiting, _): .waiting
    case (.working, .generation?): isReported ? .failed : .notReached
    case (.working, _): .working
    }
  }
}

extension GenerationTimeline where Header == EmptyView {
  init(
    wait: GenerationWait, failure: GenerationFailure? = nil, isActing: Bool = false,
    act: (() -> Void)? = nil, retryInBar: Bool = false
  ) {
    self.init(
      wait: wait, failure: failure, isActing: isActing, act: act, retryInBar: retryInBar
    ) { EmptyView() }
  }
}

/// Main's `useAnimatedProgress`: between reports the bar drifts toward the end of the running
/// phases, never full before the work is, and never back unless the run started over.
struct GenerationWaitBar: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let wait: GenerationWait

  var body: some View {
    TimelineView(.animation(minimumInterval: 1, paused: wait.isDone)) { context in
      let shown = wait.shownShare(at: context.date)

      HStack(spacing: 12) {
        // A report eases the bar on; the drift between reports steps once a second, as the ring
        // does, so a wait left open isn't redrawn every frame.
        FilledParts(
          share: shown, weights: wait.visiblePhases.map(\.seconds),
          states: wait.visiblePhases.map(\.state)
        )
        .animation(reduceMotion ? nil : .easeOut(duration: 0.7), value: wait.progress.share)

        Text(shown, format: .percent.precision(.fractionLength(0)))
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          .frame(minWidth: 32, alignment: .trailing)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(wait.kind.name))
      .accessibilityValue(Text(shown, format: .percent.precision(.fractionLength(0))))
    }
  }
}

extension GenerationWait.Kind {
  init(_ readiness: Components.Schemas.LessonReadiness) {
    self = readiness.kind == .challenge ? .challenge : .lesson
  }

  /// What the wait is for, as its bar and strip say it.
  var name: LocalizedStringResource {
    switch self {
    case .understanding:
      LocalizedStringResource(
        "Reading your goal", table: "Onboarding", comment: "VoiceOver: the bar of a wait")
    case .curriculum:
      LocalizedStringResource(
        "Building your plan", table: "Onboarding", comment: "VoiceOver: the bar of a wait")
    case .firstLesson:
      LocalizedStringResource(
        "Getting your first lessons ready", table: "Onboarding",
        comment: "VoiceOver: the bar of a wait")
    case .placement, .placementQuestions:
      LocalizedStringResource(
        "Getting your test ready", table: "Onboarding")
    case .explanation:
      LocalizedStringResource(
        "Writing your explanation", table: "Onboarding", comment: "VoiceOver: the bar of a wait")
    case .levelTestBank:
      LocalizedStringResource(
        "Preparing your level test", table: "Onboarding", comment: "VoiceOver: the bar of a wait")
    case .lesson:
      LocalizedStringResource(
        "Writing your lesson", table: "Player")
    case .challenge:
      LocalizedStringResource(
        "Writing your challenge", table: "Player")
    case .mockPaper:
      LocalizedStringResource("Getting your mock exam ready", table: "Mock")
    }
  }
}

/// Each phase's part of the bar, as wide as its usual time, filled as far as the wait got.
private struct FilledParts: View, Animatable {
  var share: Double
  let weights: [Double]
  let states: [GenerationWait.PhaseState]

  var animatableData: Double {
    get { share }
    set { share = newValue }
  }

  var body: some View {
    MeterParts(parts: parts, height: 4, gap: 3)
  }

  private var parts: [MeterParts.Part] {
    zip(weights, GenerationWait.phaseFills(share: share, weights: weights, states: states)).map {
      MeterParts.Part(weight: $0, fill: .share($1))
    }
  }
}

extension GenerationWait {
  /// How much of each phase's part `share` (0 to 1) of the whole bar fills, each by its own state,
  /// so phases running side by side fill as they finish: a done part is full, a waiting one empty,
  /// and the running ones share what `share` reaches past the done ones.
  static func phaseFills(share: Double, weights: [Double], states: [PhaseState]) -> [Double] {
    let parts = zip(weights, states)
    let done = parts.filter { $0.1 == .done }.reduce(0) { $0 + $1.0 }
    let running = parts.filter { $0.1 == .working }.reduce(0) { $0 + $1.0 }
    let reached = min(max(share, 0), 1) * weights.reduce(0, +)
    let runningFill = running > 0 ? min(1, max(0, (reached - done) / running)) : 0

    return states.map { state in
      switch state {
      case .done: 1
      case .working: runningFill
      case .waiting: 0
      }
    }
  }
}

struct GenerationPhaseRow: View {
  enum Status {
    case waiting
    case working
    case done
    /// Where a run that failed stopped.
    case failed
    /// A step a run that stopped never got to.
    case notReached
  }

  let phase: GenerationWait.Phase
  let status: Status
  let isFollowing: Bool
  let clockOffset: TimeInterval?

  /// Main's 1rem mark column and 20pt line.
  @ScaledMetric(relativeTo: .subheadline) private var markWidth = 16.0
  @ScaledMetric(relativeTo: .subheadline) private var lineHeight = 20.0
  @ScaledMetric(relativeTo: .subheadline) private var dot = 8.0

  var body: some View {
    HStack(alignment: .top, spacing: 12) {
      mark
        .frame(width: markWidth, height: lineHeight)

      VStack(alignment: .leading, spacing: 2) {
        Text(phase.label)
          .typeStyle(isEmphasized ? TypeStyle.body.weight(.medium) : .body)
          .foregroundStyle(isEmphasized ? Color(.foreground) : .mutedForeground)
          .frame(minHeight: lineHeight)

        if status == .working, isFollowing {
          GenerationPhaseDetail(phase: phase)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      time
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
        .frame(minHeight: lineHeight)
        .accessibilityHidden(true)
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(statusText)
  }

  private var isEmphasized: Bool {
    status == .working || status == .failed
  }

  @ViewBuilder
  private var mark: some View {
    switch status {
    case .waiting:
      Circle()
        .strokeBorder(.faint, lineWidth: 1)
        .frame(width: dot, height: dot)
    case .working:
      Circle()
        .fill(Color(.foreground))
        .frame(width: dot, height: dot)
    case .done:
      Image(systemName: "checkmark")
        .typeStyle(.body)
        .foregroundStyle(.faint)
    case .failed:
      Image(systemName: "pause.circle")
        .typeStyle(.body)
        .foregroundStyle(.warningText)
    case .notReached:
      Circle()
        .strokeBorder(.faint, style: StrokeStyle(lineWidth: 1, dash: [2, 2]))
        .frame(width: markWidth, height: markWidth)
    }
  }

  @ViewBuilder
  private var time: some View {
    if let startedAt = phase.startedAt {
      if status == .done, let endedAt = phase.endedAt {
        Text(GenerationClock.text(endedAt.timeIntervalSince(startedAt)))
      } else if status == .working, isFollowing, let clockOffset {
        TimelineView(.periodic(from: .now, by: 1)) { context in
          Text(GenerationClock.text(context.date.timeIntervalSince(startedAt) - clockOffset))
        }
      }
    }
  }

  private var statusText: Text {
    switch status {
    case .waiting:
      Text(
        "Not started yet", tableName: "Onboarding",
        comment: "VoiceOver: a step of a wait that hasn't started")
    case .working:
      Text(
        "In progress", tableName: "Onboarding",
        comment: "VoiceOver: the step of a wait that's running")
    case .done:
      Text(
        "Done", tableName: "Onboarding", comment: "[completion-status] A finished step of a wait")
    case .failed:
      Text(
        "Stopped here", tableName: "Onboarding",
        comment: "VoiceOver: the step of a wait where a failed run stopped")
    case .notReached:
      Text(
        "Not reached", tableName: "Onboarding",
        comment: "VoiceOver: a step of a wait that stopped before getting to it")
    }
  }
}

/// A line of what the phase is doing, a new one every few seconds, or the newest skill it wrote.
private struct GenerationPhaseDetail: View {
  let phase: GenerationWait.Phase

  @State private var tick = 0

  var body: some View {
    Group {
      if let skillName = phase.skillName {
        Text(skillName)
          .lineLimit(1)
      } else if let line = phase.detailLine(tick: tick) {
        Text(line)
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
    .task {
      while !Task.isCancelled {
        do {
          try await Task.sleep(for: .milliseconds(Int.random(in: 2200...3600)))
        } catch {
          return
        }

        tick += 1
      }
    }
  }
}

enum GenerationClock {
  /// Main's `formatClock`: whole seconds rounded up, as "0:18" or "1:02:05".
  static func text(_ seconds: TimeInterval) -> String {
    PlanDate.clock(seconds: Int(max(0, seconds.rounded(.up))))
  }
}
