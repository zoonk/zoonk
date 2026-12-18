import Foundation
import Observation

/// What a saved answer says of the setup: the goal it's for and the steps it still lists.
struct SetupReply: Equatable, Sendable {
  let goalID: String
  let steps: [Components.Schemas.PathOnboardingStep]
  /// The onboarding missions after the answer, naming those it finished.
  var missions: OnboardingMissions?

  init(
    goalID: String, steps: [Components.Schemas.PathOnboardingStep],
    missions: OnboardingMissions? = nil
  ) {
    self.goalID = goalID
    self.steps = steps
    self.missions = missions
  }

  init(_ view: GoalOnboarding) {
    self.init(
      goalID: view.goal.id, steps: view.steps,
      missions: view.onboardingMissions.flatMap { OnboardingMissions($0.value1) })
  }
}

/// The first answer has its own Continue, but the pair goes to the server together.
struct FollowUpDraft {
  private let key: String

  init(goalID: String) {
    key = "onboarding.follow-up.\(goalID)"
  }

  func keep(question: String, previous: String, answer: String) {
    UserDefaults.standard.set(
      ["question": question, "previous": previous, "answer": answer], forKey: key)
  }

  func opening(questions: [String], answers: [String]) -> [String] {
    guard questions.count > 1, answers.count == questions.count,
      let draft = UserDefaults.standard.dictionary(forKey: key),
      draft["question"] as? String == questions.first,
      draft["previous"] as? String == answers.first,
      let answer = draft["answer"] as? String
    else { return answers }

    var opened = answers
    opened[0] = answer
    return opened
  }

  func saved(_ answer: String) {
    if UserDefaults.standard.dictionary(forKey: key)?["answer"] as? String == answer {
      clear()
    }
  }

  func clear() {
    UserDefaults.standard.removeObject(forKey: key)
  }
}

/// Setup's answers and where the learner is, above the step screens so a fold or a rotation never
/// loses an answer. Answers go out one at a time, oldest first, each with a deadline.
@MainActor
@Observable
final class GoalSetupFlow {
  typealias Send = @MainActor (OnboardingAnswer, String) async throws -> SetupReply

  enum LeaveControl {
    case close
    case finishLater
  }

  private(set) var answers: SetupAnswers
  private(set) var followUpIndex = 0
  /// The onboarding missions the last saved answer finished, for their moment.
  private(set) var finishedMissions: OnboardingMissions?
  /// When the screen shown came on from a touch on the bar, which a second touch may follow.
  private(set) var shownByTouchAt: ContinuousClock.Instant?
  private var pendingLeave: (control: LeaveControl, onSaved: () -> Void)?

  var leavingFrom: LeaveControl? { pendingLeave?.control }

  @ObservationIgnored private let send: Send
  @ObservationIgnored private let deadline: Duration
  @ObservationIgnored private var isSending = false
  /// The last touch not yet spent by a press: a busy phone can receive it long after it began.
  @ObservationIgnored private var touch:
    (beganAt: ContinuousClock.Instant, receivedAt: ContinuousClock.Instant)?
  /// When the touch a press on setup's bar came from began: only a screen that touch moved on is
  /// guarded, never one a keyboard's Return moved on after a touch on a field.
  @ObservationIgnored private var barTouchBeganAt: ContinuousClock.Instant?
  @ObservationIgnored private var waitingTouch: Int?
  /// Start over drops the answers not sent, and a reply still on its way changes nothing.
  @ObservationIgnored private var round = 0

  init(answers: SetupAnswers, deadline: Duration = .seconds(15), send: @escaping Send) {
    self.answers = answers
    self.deadline = deadline
    self.send = send
  }

  /// `step` is the screen that sent it: one no longer shown answers nothing. `waits`: the step
  /// decides what follows (core's `decidesWhatFollows`), so it stays until saved.
  func answer(
    _ input: [String: Any], for step: Components.Schemas.PathOnboardingStep,
    steps: [Components.Schemas.PathOnboardingStep], waits: Bool,
    at now: ContinuousClock.Instant = .now
  ) {
    guard pendingLeave == nil else {
      return
    }

    guard let answer = Self.decode(input) else {
      assertionFailure("Setup sent an answer the contract doesn't take: \(input)")
      return
    }

    let shown = answers.current
    let waiting = answers.queue.waitingOn

    answers.answer(
      answer, for: step, skipsProfile: input["question"] as? String == "skipProfile",
      waits: waits, steps: steps)

    let byTouch = takeTouch(at: now)
    if answers.current != shown {
      followUpIndex = 0
      shownByTouchAt = byTouch ? now : nil
    } else if answers.queue.waitingOn != waiting {
      waitingTouch = byTouch ? answers.queue.waitingOn : nil
    }

    sendNext()
  }

  /// A touch began on setup's screen.
  func touched(
    at beganAt: ContinuousClock.Instant = .now, receivedAt: ContinuousClock.Instant? = nil
  ) {
    touch = (beganAt, receivedAt ?? beganAt)
  }

  /// A press on setup's bar went through: a second touch of its tap may land on what it opens.
  func pressedBar() {
    barTouchBeganAt = touch?.beganAt
  }

  /// Whether a touch on the bar made this press. It's spent either way, so a key pressed next isn't
  /// taken for it.
  private func takeTouch(at now: ContinuousClock.Instant) -> Bool {
    defer {
      touch = nil
      barTouchBeganAt = nil
    }
    guard let touch, SecondTap.isTouchPress(receivedAt: touch.receivedAt, at: now) else {
      return false
    }
    return barTouchBeganAt == touch.beganAt
  }

  /// A press on the bar that's the second touch of a tap that just moved the screen on.
  func ignoresBarPress(at now: ContinuousClock.Instant = .now) -> Bool {
    guard let touch, let shownByTouchAt,
      SecondTap.isTouchPress(receivedAt: touch.receivedAt, at: now),
      touch.beganAt - shownByTouchAt < SecondTap.window
    else {
      return false
    }

    self.touch = nil
    return true
  }

  /// A press on a control that came by itself, such as "Start lesson 1" as lesson 1 got ready: one
  /// made before the learner could see it was meant for what was there. A touch counts from when it
  /// began; a key, Switch Control or VoiceOver from now.
  func ignoresArrivedPress(
    arrivedAt: ContinuousClock.Instant, at now: ContinuousClock.Instant = .now
  )
    -> Bool
  {
    let madeAt =
      touch.flatMap {
        SecondTap.isTouchPress(receivedAt: $0.receivedAt, at: now) ? $0.beganAt : nil
      }
      ?? now
    touch = nil
    return madeAt - arrivedAt < SecondTap.window
  }

  /// The learner's own press changed the bar's buttons, as "Answer first" does: a second touch of
  /// the same tap presses nothing.
  func changedBar(at now: ContinuousClock.Instant = .now) {
    shownByTouchAt = takeTouch(at: now) ? now : nil
  }

  func retry() {
    answers.retry()
    sendNext()
  }

  /// Leaving waits for the answers on their way. Once one failed or was refused, it goes now: what
  /// didn't save is asked again next time, so a learner with no network is never held here.
  func leave(from control: LeaveControl, onSaved: @escaping () -> Void) {
    guard pendingLeave == nil else {
      return
    }

    if answers.queue.failed || answers.queue.refused != nil {
      abandon()
      onSaved()
    } else if answers.queue.answers.isEmpty {
      onSaved()
    } else {
      pendingLeave = (control, onSaved)
    }
  }

  func cancelLeaving() {
    pendingLeave = nil
  }

  func askRequired(_ required: [Components.Schemas.PathOnboardingStep]) {
    answers.askRequired(required)
  }

  func open(_ step: Components.Schemas.PathOnboardingStep) {
    answers.open(step)
    shownByTouchAt = nil
  }

  /// Start over: the answers not sent yet are dropped, and the reply of the one out changes nothing.
  func abandon() {
    cancelLeaving()
    round += 1
    answers.queue = AnswerQueue(nextID: answers.queue.nextID)
  }

  func nextFollowUp(at now: ContinuousClock.Instant = .now) {
    guard answers.current == .followUps, pendingLeave == nil, !answers.isWaiting else { return }
    followUpIndex += 1
    shownByTouchAt = takeTouch(at: now) ? now : nil
  }

  func back(followUpCount: Int, returns: (Components.Schemas.PathOnboardingStep) -> Bool) {
    guard pendingLeave == nil, !answers.isWaiting else {
      return
    }

    shownByTouchAt = nil
    if answers.current == .followUps && followUpIndex > 0 {
      followUpIndex -= 1
      return
    }

    answers.back(returns: returns)
    followUpIndex = answers.current == .followUps ? max(0, followUpCount - 1) : 0
  }

  private func sendNext() {
    guard !isSending, let next = answers.answerToSend else {
      return
    }

    isSending = true
    answers.markSending(next.id)

    let goalID = answers.goalID
    let send = send
    let deadline = deadline
    let sentIn = round

    Task { [weak self] in
      let outcome: Result<SetupReply, Error>

      do {
        outcome = .success(
          try await Self.withDeadline(deadline) { try await send(next.answer, goalID) })
      } catch {
        outcome = .failure(error)
      }

      guard let self else {
        return
      }

      self.isSending = false

      guard self.round == sentIn else {
        self.sendNext()
        return
      }

      self.settle(next.id, outcome)
      self.settleLeave()
      self.sendNext()
    }
  }

  private func settleLeave() {
    guard let pendingLeave else {
      return
    }

    if answers.queue.failed || answers.queue.refused != nil {
      cancelLeaving()
    } else if answers.queue.answers.isEmpty {
      cancelLeaving()
      pendingLeave.onSaved()
    }
  }

  private func settle(_ id: Int, _ outcome: Result<SetupReply, Error>) {
    let shown = answers.current

    defer {
      if answers.current != shown {
        followUpIndex = 0
        shownByTouchAt = id == waitingTouch ? .now : nil
      }
    }

    switch outcome {
    case .success(let reply):
      answers.save(id, goalID: reply.goalID, steps: reply.steps)
      if reply.missions?.finished.isEmpty == false {
        finishedMissions = reply.missions
      }
    case .failure(let refusal as OnboardingError) where refusal.isAnswer:
      answers.refuse(id, because: refusal)
    case .failure:
      answers.fail()
    }
  }

  /// Past the deadline the request is cancelled and the save counts as failed at once, even when
  /// the request takes a while to stop.
  private static func withDeadline<Value: Sendable>(
    _ deadline: Duration, _ work: @escaping @MainActor () async throws -> Value
  ) async throws -> Value {
    let race = DeadlineRace<Value>()

    return try await withCheckedThrowingContinuation { continuation in
      race.continuation = continuation

      let request = Task { @MainActor in
        do {
          race.finish(.success(try await work()))
        } catch {
          race.finish(.failure(error))
        }
      }

      race.timer = Task { @MainActor in
        guard (try? await Task.sleep(for: deadline)) != nil else {
          return
        }

        request.cancel()
        race.finish(.failure(OnboardingError.failed(.network)))
      }
    }
  }

  private static func decode(_ input: [String: Any]) -> OnboardingAnswer? {
    guard let data = try? JSONSerialization.data(withJSONObject: input) else {
      return nil
    }

    return try? JSONDecoder().decode(OnboardingAnswer.self, from: data)
  }
}

/// Two quick touches on Continue answer one screen and press the same place on the next. Only a
/// touch that began right after a touch on the bar moved the screen on is ignored, however late a
/// busy phone delivers it; Back, a keyboard, Switch Control or VoiceOver press always counts.
enum SecondTap {
  static let window = Duration.milliseconds(400)
  /// A press longer than this after its touch arrived came from somewhere else, such as a keyboard.
  static let pressLength = Duration.seconds(2)

  static func isTouchPress(
    receivedAt: ContinuousClock.Instant?, at now: ContinuousClock.Instant
  ) -> Bool {
    guard let receivedAt else {
      return false
    }

    return now - receivedAt < pressLength
  }
}

@MainActor
private final class DeadlineRace<Value: Sendable> {
  var continuation: CheckedContinuation<Value, Error>?
  var timer: Task<Void, Never>?

  func finish(_ result: Result<Value, Error>) {
    timer?.cancel()
    continuation?.resume(with: result)
    continuation = nil
  }
}
