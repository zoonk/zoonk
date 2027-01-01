import SwiftUI

/// Steps map to phases the way `packages/learn/src/generation/generation-kinds.ts` maps them, with
/// each phase's usual duration and label.
struct GenerationWait: Equatable, Sendable {
  enum Kind: Sendable {
    case understanding
    case curriculum
    /// Learn's wait for a goal's plan: the goal's run until its plan saves the first lessons.
    case firstLesson
    /// The goal's run while placement waits for its questions.
    case placement
    case placementQuestions
    case explanation
    case levelTestBank
    case lesson
    case challengeQuestions
    case writingPrompt
    /// The run writing the paper of a mock the learner waits to start.
    case mockPaper
    /// The run filling the learner's own page from their CV.
    case cvImport
  }

  enum PhaseState: Equatable, Sendable {
    case waiting
    case working
    case done
  }

  struct Phase: Equatable, Identifiable, Sendable {
    let id: String
    let label: LocalizedStringResource
    /// Shown only once one of its steps is reported: runs skip it when it doesn't apply.
    let isOptional: Bool
    /// Can run at the same time as the phase before it, so each starts and finishes on its own steps.
    var runsAlongside = false
    /// Its usual duration on real runs, which weighs it in the bar.
    let seconds: Double
    var state = PhaseState.waiting
    var isReported = false
    /// The server's times, so a phase's clock reads the same after a reconnection replays its steps.
    var startedAt: Date?
    var endedAt: Date?
  }

  /// A learn goal's first lesson, which its plan's run writes before the plan.
  struct FirstLesson: Equatable, Sendable {
    let id: String
    let title: String
    /// How long it takes; nil from a run that started before runs said.
    var minutes: Int?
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
  /// a reconnect: for the lesson the read names, either side calling it ready makes it ready, and
  /// the read calling it done makes it done. `FirstLessonPoll` reads again when they differ.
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

    // The goal's saved opening is lesson 1: an answer can clear or replace what the run picked, so
    // a lesson the read doesn't name is never offered.
    guard let read, read.id == live.id else {
      return read
    }

    var merged = live
    // The stream says the minutes planned for lesson 1; the read says the written lesson's own.
    merged.minutes = read.minutes ?? live.minutes
    merged.isReady = live.isReady || read.isReady || live.isDone || read.isDone
    merged.isDone = live.isDone || read.isDone
    merged.isStopped = !merged.isReady && read.isStopped
    return merged
  }

  /// Main's `getRunStartedAt`: when the run began, on this device's clock; nil until it reports a
  /// step.
  var runStartedAt: Date? {
    phases.compactMap(\.startedAt).min().map { $0 + (clockOffset ?? 0) }
  }

  var workingLabel: String? {
    visiblePhases.first { $0.state == .working }.map { String(localized: $0.label) }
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
    let running = runningStage.filter { $0.state != .done }.map(\.seconds)

    return (done / total, (done + running.reduce(0, +)) / total, running.max())
  }

  /// What runs now, with what's still to start beside it.
  private var runningStage: [Phase] {
    guard
      let next = phases.firstIndex(where: { $0.state != .done && (!$0.isOptional || $0.isReported) }
      )
    else { return [] }
    let stage = phases[stage(of: next)].filter { !$0.isOptional || $0.isReported }
    return stage.contains { $0.state != .waiting } ? stage : []
  }

  /// How long a run usually takes, from its phases' usual durations: a phase only some runs have,
  /// such as a mock's listening, isn't usual.
  static func usualSeconds(_ kind: Kind) -> Double {
    phases(for: kind).filter { !$0.isOptional }.reduce(0) { $0 + $1.seconds }
  }

  /// Estimates are never the finish line: only the end of the work fills the bar.
  private static let driftCap = 0.97
  private static let driftSeconds = 30.0

  /// The share every bar and ring of this wait shows at `date`: never full before the work is, and
  /// never back unless the run started over.
  func shownShare(at date: Date) -> Double {
    isDone ? 1 : min(Self.driftCap, shownShare(drift, at: date))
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

    // A replayed report can name when the running stage began without moving the share, as a
    // reload does: the bar then goes on from that start instead of from when the screen opened.
    let learnedStart = drift.stageStart == nil && runningSince != nil

    guard learnedStart || progress.share != drift.share || progress.target != drift.target else {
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
    if clockOffset == nil {
      clockOffset = event.clockOffset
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
        id: id, title: title, minutes: event.lessonMinutes ?? known?.minutes,
        isReady: known?.isReady ?? false, startedAt: known?.startedAt ?? event.at,
        endedAt: known?.endedAt)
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

      phases[index].isReported = true
      start(stage, at: at)

      // A step reported again keeps its first completion's time.
      if event.status == "completed", completedSteps.insert(event.step).inserted,
        Self.steps(of: id, kind: kind).isSubset(of: completedSteps)
      {
        // A step that finishes after the wait moved on still ends its phase then.
        phases[index].endedAt = [phases[index].endedAt, at].compactMap(\.self).max()
        end(index, at: at)
        startNextStage(after: stage, at: at)
      }

      // Learn builds the first day once the plan is saved, while the outlines go on.
      if event.status == "completed",
        ([.curriculum, .firstLesson].contains(kind) && event.step == "createPlan")
          || (kind == .explanation && event.step == "writeExplanation")
          || (kind == .writingPrompt && event.step == "writeWritingPrompt")
      {
        finish(at: at)
      }
    }
  }

  /// A stage starts when the one before it finished, so the clocks run on from each other. Once the
  /// run reports a phase of it, only those it reported are at work.
  private mutating func start(_ stage: Range<Int>, at: Date?) {
    let previous = stage.lowerBound > 0 ? self.stage(of: stage.lowerBound - 1) : nil
    let startedAt = previous.flatMap { phases[$0].compactMap(\.endedAt).max() } ?? at

    let isReported = phases[stage].contains(where: \.isReported)

    for index in stage where phases[index].state != .done {
      phases[index].state = isReported && !phases[index].isReported ? .waiting : .working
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
    case .challengeQuestions:
      ["writeChallengeQuestions": .phase("questions"), "challengeQuestionsReady": .done]
    case .writingPrompt:
      ["writeWritingPrompt": .phase("question"), "ready": .done, "signUpRequired": .done]
    case .mockPaper:
      [
        "writeMockTexts": .phase("texts"), "writeMockQuestions": .phase("questions"),
        "recordMockListening": .phase("listening"), "mockPaperReady": .done,
      ]
    case .cvImport:
      [
        "openCv": .phase("open"), "findWork": .phase("find"), "fillPage": .phase("fill"),
        "cvReady": .done,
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
      isOptional: false, seconds: 8),
    Phase(
      id: "notice",
      label: LocalizedStringResource(
        "Reading your material", table: "Onboarding",
        comment: "A step of the wait while a plan is built from the learner's own material"),
      isOptional: true, seconds: 15),
    Phase(
      id: "skills",
      label: LocalizedStringResource(
        "Choosing what to learn", table: "Onboarding",
        comment: "A step of the wait while a plan is built"),
      isOptional: false, seconds: 60),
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
          isOptional: false, seconds: 8),
        Phase(
          id: "dates",
          label: LocalizedStringResource(
            "Checking the exam dates", table: "Onboarding",
            comment: "A step of the wait while a typed goal is read, when it's an exam"),
          isOptional: true, seconds: 12),
      ]
    case .curriculum:
      goalPhases + [
        Phase(
          id: "plan",
          label: LocalizedStringResource(
            "Putting your lessons in order", table: "Onboarding",
            comment: "A step of the wait while a plan is built"),
          isOptional: false, seconds: 15)
      ]
    case .firstLesson:
      goalPhases + [
        Phase(
          id: "day",
          label: LocalizedStringResource(
            "Planning your first lessons", table: "Onboarding",
            comment: "A step of the wait on Learn while a goal's plan is built"),
          isOptional: false, seconds: 15)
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
          isOptional: false, seconds: 40)
      ]
    case .explanation:
      [
        Phase(
          id: "read",
          label: LocalizedStringResource(
            "Reading your question", table: "Onboarding",
            comment: "A step of the wait while a quick explanation is written"),
          isOptional: false, seconds: 2),
        Phase(
          id: "find",
          label: LocalizedStringResource(
            "Checking if someone asked it before", table: "Onboarding",
            comment: "A step of the wait while a quick explanation is written"),
          isOptional: false, seconds: 2),
        Phase(
          id: "write",
          label: LocalizedStringResource(
            "Writing about 5 short screens", table: "Onboarding",
            comment: "A step of the wait while a quick explanation is written"),
          isOptional: false, seconds: 12),
      ]
    case .levelTestBank:
      [
        Phase(
          id: "bank",
          label: LocalizedStringResource(
            "Getting the questions ready", table: "Onboarding",
            comment: "The step of the wait while a language's level test questions are written"),
          isOptional: false, seconds: 60)
      ]
    case .lesson:
      [
        Phase(
          id: "plan",
          label: LocalizedStringResource(
            "Planning the lesson", table: "Player"),
          isOptional: false, seconds: 30),
        Phase(
          id: "draw",
          label: LocalizedStringResource(
            "Drawing the pictures", table: "Player",
            comment:
              "A step Zoonk shows while it prepares a lesson, saying what it is doing, like \"Planning the lesson\" and \"Writing the lesson\" before it."
          ),
          isOptional: false, seconds: 90),
        Phase(
          id: "write",
          label: LocalizedStringResource(
            "Writing the lesson", table: "Player"),
          isOptional: false, runsAlongside: true, seconds: 60),
        Phase(
          id: "mark",
          label: LocalizedStringResource(
            "Highlighting the key ideas", table: "Player",
            comment:
              "A step Zoonk shows while it prepares a lesson, saying what it is doing, like \"Planning the lesson\" and \"Writing the lesson\" before it. \"Ideas\" are the lesson map's ideas, as in \"Idea 2 of 4\"."
          ),
          isOptional: true, runsAlongside: true, seconds: 10),
      ]
    case .challengeQuestions:
      [
        Phase(
          id: "questions",
          label: LocalizedStringResource(
            "Writing questions on what you studied", table: "Session",
            comment: "The step of the wait while a fight's questions are written"),
          isOptional: false, seconds: 32)
      ]
    case .writingPrompt:
      [Phase(id: "question", label: writingQuestion, isOptional: false, seconds: 45)]
    case .cvImport:
      [
        Phase(id: "open", label: readingCV, isOptional: false, seconds: 6),
        Phase(
          id: "find",
          label: LocalizedStringResource(
            "Finding your jobs and schools", table: "People",
            comment: "While somebody's CV is read to fill their page."),
          isOptional: false, seconds: 18),
        Phase(
          id: "fill",
          label: LocalizedStringResource(
            "Filling your page", table: "People",
            comment: "While somebody's CV is read: what it said goes on their page."),
          isOptional: false, seconds: 2),
      ]
    }
  }

  fileprivate static let readingCV = LocalizedStringResource(
    "Reading your CV", table: "People", comment: "While somebody's CV is read to fill their page.")

  fileprivate static let writingQuestion = LocalizedStringResource(
    "Writing your question", table: "Session",
    comment: "The wait while an essay's question is written")
}

enum GenerationFailure: Equatable, Sendable {
  case notStarted
  case connection
  case generation

}

/// A run as a wait shows it, and what it reported on the side.
struct FollowedRun {
  var id: String? = nil
  var ended = false
  let wait: GenerationWait
  let failure: GenerationFailure?
  let isRestarting: Bool
  /// Nil when nothing can be done about the failure.
  let retry: (() -> Void)?

  /// Stopped or never started, not just a lost stream: the work needs starting again.
  var isStopped: Bool {
    failure == .generation || failure == .notStarted
  }
}

/// Follows a run for a wait. It never gives up silently: no run, a lost stream or a stopped run
/// each say so, with the way out.
struct GenerationFollower<Content: View>: View {
  let generationID: String?
  let kind: GenerationWait.Kind
  var namespace: String?
  /// Says the run's phase as it changes. A screen whose own content the learner reads, such as a
  /// question over the wait, doesn't.
  var announces = true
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
  /// Why a run without `restart` stopped, when it said, before its result is read.
  var onStop: ((_ reason: String?) -> Void)?
  @ViewBuilder let content: (FollowedRun) -> Content

  @Environment(OnboardingStore.self) private var onboarding
  @State private var wait: GenerationWait?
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
      isRestarting: isRestarting,
      retry: failure.flatMap { failure -> (() -> Void)? in
        failure == .connection || restart != nil ? { retry(failure) } : nil
      })

    content(run)
      .announcesStatus(announces && run.failure == nil ? run.wait.workingLabel : nil)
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
    case stopped(reason: String?)
    /// The stream broke and gave up reconnecting: the run may still be working.
    case lost
  }

  private func follow(_ id: String) async -> Ending {
    var current = GenerationWait(kind: kind).started
    wait = current

    do {
      for try await var event in onboarding.events(generationID: id, namespace: namespace) {
        event.clockOffset = onboarding.clockOffset(run: id, measured: event.clockOffset)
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
    } catch {
      return GenerationStopped.endsRun(error)
        ? .stopped(reason: (error as? GenerationStopped)?.reason) : .lost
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
    case .stopped(let reason):
      onStop?(reason)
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

/// A wait on its own: its heading and the run's timeline, for the waits with no lesson to try.
struct GenerationWaitView<Leading: View>: View {
  let title: LocalizedStringResource
  let generationID: String?
  let kind: GenerationWait.Kind
  var readGenerationID: (() async -> String?)?
  var restart: (() async throws -> String?)?
  let readResult: () async -> Bool
  @ViewBuilder var leading: () -> Leading

  var body: some View {
    GenerationFollower(
      generationID: generationID, kind: kind, readGenerationID: readGenerationID,
      restart: restart, readResult: readResult
    ) { run in
      ZoonkList {
        leading()

        if run.failure == nil { StepHeader(title: Text(title)) }

        Section {
          GenerationTimeline(
            wait: run.wait, failure: run.failure, isActing: run.isRestarting, act: run.retry)
        }
        .listRowSeparator(.hidden)
      }
    }
  }
}

struct GenerationFailureSection: View {
  let failure: GenerationFailure
  var isActing = false
  let act: (() -> Void)?

  var body: some View {
    Section {
      GenerationFailureNotice(failure: failure, standalone: true, isActing: isActing, act: act)
    }
  }
}

/// Main's `GenerationFailureNotice`: what went wrong and its way out, in place of the wait's bar.
struct GenerationFailureNotice: View {
  let failure: GenerationFailure
  var standalone = false
  var isActing = false
  let act: (() -> Void)?
  @ScaledMetric(relativeTo: .largeTitle) private var mark = 40.0

  var body: some View {
    Group {
      if standalone {
        VStack(alignment: .leading, spacing: 12) {
          icon
            .resizable()
            .scaledToFit()
            .frame(width: mark, height: mark)
            .foregroundStyle(.warningText)
            .accessibilityHidden(true)
          content
        }
      } else {
        HStack(alignment: .top, spacing: 12) {
          icon
            .markColumn()
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
          content
        }
        .noticeCard()
      }
    }
    .announcesAlert([title, description].compactMap(\.self).joinedSentences())
    .reportsShownFailure(shown)
  }

  private var icon: Image {
    Image(systemName: failure == .connection ? "wifi.slash" : "exclamationmark.circle")
  }

  private var content: some View {
    VStack(alignment: .leading, spacing: standalone ? 8 : 2) {
      Text(title)
        .typeStyle(standalone ? .pageTitle : .sectionTitle)
        .accessibilityAddTraits(.isHeader)
        .foregroundStyle(Color(.foreground))

      if let description {
        Text(description)
          .typeStyle(standalone ? .body : .note)
          .foregroundStyle(.mutedForeground)
      }

      if let act {
        Button(action: act) {
          action
        }
        .mainActionUnlessBarHoldsOne()
        .controlSize(.large)
        .buttonSizing(.flexible)
        .disabled(isActing)
        .padding(.top, 8)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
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
        localized: "It may still be working.", table: "Onboarding",
        comment:
          "Under 'Connection lost': the app stopped getting updates on something being prepared, which may still be getting ready."
      )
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

struct GenerationTimeline: View {
  let wait: GenerationWait
  var failure: GenerationFailure?
  var isActing = false
  var act: (() -> Void)?

  var body: some View {
    if let failure {
      GenerationFailureNotice(
        failure: failure, standalone: wait.kind != .lesson,
        isActing: isActing, act: act)
    } else {
      GenerationWaitBar(wait: wait)
    }
  }
}

struct GenerationWaitBar: View {
  let wait: GenerationWait
  /// A title over the bar already says what the wait is for, so a step with the same words is left out.
  var isTitled = true

  var body: some View {
    TimelineView(.periodic(from: .now, by: 1)) { context in
      let phases = wait.visiblePhases
      let step = phases.first { $0.state == .working }?.label
      GenerationMeter(
        label: Text(wait.kind.name), share: wait.shownShare(at: context.date),
        weights: phases.map(\.seconds), states: phases.map(\.state),
        step: step.flatMap {
          isTitled && String(localized: $0) == String(localized: wait.kind.name) ? nil : Text($0)
        },
        compact: wait.kind == .mockPaper
      )
    }
  }
}

/// About how long a wait has left, on its own ("2 min") and in words ("About 2 min left").
struct WaitTimeLeft {
  let duration: String
  let words: String
}

/// About how long a run has left, in steps of 15 seconds; nothing once it's nearly done.
func waitTimeLeft(weights: [Double], share: Double) -> WaitTimeLeft? {
  let remaining = weights.reduce(0, +) * (1 - share)
  guard remaining >= 15 else { return nil }
  let duration = progressLearningTime(Int((remaining / 15).rounded()) * 15)
  return WaitTimeLeft(
    duration: duration, words: String(localized: "About \(duration) left", table: "Mock"))
}

/// Main's `WaitLine`: the labels under a run's bar, the step it's on, shimmering while it works, over
/// about how long is left.
private struct WaitLine: View {
  var step: Text?
  var time: String?
  var isWorking: Bool

  var body: some View {
    if step != nil || time != nil {
      VStack(alignment: .leading, spacing: 2) {
        step?.shimmering(isWorking)
        if let time {
          Text(time).foregroundStyle(.mutedForeground)
        }
      }
      .typeStyle(.note)
    }
  }
}

/// Main's `WaitMeter`: a followed run's bar over the step it's on and about how long is left.
struct GenerationMeter: View {
  let label: Text
  let share: Double
  let weights: [Double]
  let states: [GenerationWait.PhaseState]
  var step: Text?
  var compact = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    VStack(alignment: .leading, spacing: compact ? 8 : 12) {
      FilledParts(share: share, weights: weights, states: states, compact: compact)
        .animation(reduceMotion ? nil : .easeOut(duration: 0.7), value: share)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
      WaitLine(
        step: step, time: waitTimeLeft(weights: weights, share: share)?.words, isWorking: share < 1)
    }
  }
}

struct QuestionWritingMeter: View {
  let title: Text
  let seconds: Double
  @State private var since = Date.now

  var body: some View {
    TimelineView(.periodic(from: .now, by: 1)) { context in
      let elapsed = max(0, context.date.timeIntervalSince(since))
      GenerationMeter(
        label: title, share: 0.9 * (1 - exp(-elapsed / (seconds / 2))),
        weights: [seconds], states: [.working])
    }
  }
}

extension GenerationWait.Kind {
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
    case .challengeQuestions:
      LocalizedStringResource(
        "Getting the Trickster ready", table: "Player")
    case .writingPrompt:
      GenerationWait.writingQuestion
    case .mockPaper:
      LocalizedStringResource("Getting your mock exam ready", table: "Mock")
    case .cvImport:
      GenerationWait.readingCV
    }
  }
}

/// Each phase's part of the bar, as wide as its usual time, filled as far as the wait got.
private struct FilledParts: View, Animatable {
  var share: Double
  let weights: [Double]
  let states: [GenerationWait.PhaseState]

  let compact: Bool

  var animatableData: Double {
    get { share }
    set { share = newValue }
  }

  var body: some View {
    MeterParts(parts: parts, height: compact ? 6 : 12, gap: 2)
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
    if share < 1, states.allSatisfy({ $0 == .done }) {
      let reached = share * weights.reduce(0, +)
      return weights.enumerated().map { index, weight in
        weight > 0 ? min(1, max(0, (reached - weights.prefix(index).reduce(0, +)) / weight)) : 0
      }
    }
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

/// Main's `useFirstLesson`: lesson 1 is the goal's read, and the run says what changed since for that
/// lesson. A lesson the run names that the read doesn't is read again, once for each thing the run
/// says of it; once the run is over, the goal is read until lesson 1 is ready. Reads that keep
/// failing show the wait as a lost connection, whose Reconnect reads again without starting the run
/// over.
struct FirstLessonPoll<Content: View>: View {
  let run: FollowedRun
  let read: GoalOnboarding
  var tailor = false
  @ViewBuilder let content: (FollowedRun, GenerationWait.FirstLesson?) -> Content

  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.scenePhase) private var scenePhase
  @State private var round = 0
  @State private var stoppedRound: Int?
  @State private var readFor: String?

  private struct Poll: Equatable {
    let round: Int
    let unread: String?
    let waits: Bool
  }

  var body: some View {
    let unread = run.wait.firstLesson.flatMap { lesson -> String? in
      let saved = read.firstLesson?.value1
      let newlyReady = lesson.isReady && saved?.status != .ready && saved?.status != .done
      return lesson.id != saved?.id || newlyReady ? "\(lesson.id):\(lesson.isReady)" : nil
    }
    let waits =
      (run.ended || run.isStopped) && read.lessonLimit() == nil
      && Self.isWriting(firstLesson(read))
    let poll =
      scenePhase == .active && stoppedRound != round
        && ((unread != nil && unread != readFor) || waits)
      ? Poll(round: round, unread: unread, waits: waits) : nil

    content(
      stoppedRound == round ? lost : run,
      firstLesson(read, pending: unread != nil && unread != readFor)
    )
    .task(id: poll) {
      guard let poll else { return }

      let followed = await onboarding.followFirstLesson(goalID: read.goal.id, tailor: tailor) {
        !poll.waits || $0?.lessonLimit() != nil || !Self.isWriting(firstLesson($0))
      }

      guard !Task.isCancelled else { return }

      if followed {
        readFor = poll.unread
      } else {
        stoppedRound = poll.round
      }
    }
  }

  private var lost: FollowedRun {
    FollowedRun(
      id: run.id, ended: run.ended, wait: run.wait, failure: .connection, isRestarting: false,
      retry: { round += 1 })
  }

  private func firstLesson(_ read: GoalOnboarding?, pending: Bool = false) -> GenerationWait
    .FirstLesson?
  {
    let saved = read?.firstLesson.map { GenerationWait.FirstLesson($0.value1) }
    if pending { return saved }
    return run.wait.firstLesson(
      read: saved,
      readGenerationID: read?.generationId, generationID: run.id)
  }

  /// Missing or still being written.
  private static func isWriting(_ lesson: GenerationWait.FirstLesson?) -> Bool {
    lesson.map { FirstLessonStatus($0) == .writing } ?? true
  }
}

extension Resource {
  /// A run that ended before its answer was saved reads it again a moment later.
  func reread(until isReady: (Value) -> Bool) async -> Bool {
    for attempt in 0..<5 {
      await refresh()

      if let value, isReady(value) {
        return true
      }

      guard (try? await Task.sleep(for: .seconds(attempt + 1))) != nil else {
        return true
      }
    }

    return false
  }
}
