import SwiftUI

/// One practice's turns: which one shows, what's been pressed on it, and going on or back. The
/// lesson and the mistakes notebook each keep the work and say what leaving does.
struct GuidePlay {
  let guide: PracticeGuide
  let work: GuideWork
  /// Behind the furthest turn while the learner rereads.
  let index: Int
  /// The practice is finished: its turns only show what was done.
  let isReviewing: Bool
  var silent = false
  /// `waits`: more follows in a row, such as a control being dragged.
  let save: @MainActor (_ work: GuideWork, _ waits: Bool) -> Void
  let rereadNext: @MainActor () -> Void
  let finish: @MainActor (GuideWork) -> Void

  var turn: GuideTurn { guide.turns[index] }
  var isPast: Bool { isReviewing || index < work.at }
  var done: TurnWork { work.work(on: turn) }
  var progress: TurnProgress { turn.progress(done) }
  var typing: String { work.typing[turn.id] ?? "" }

  /// It waits for the learner to answer, find a place or move a control.
  var isWaiting: Bool {
    if case .look = turn.move { return false }
    return !isPast && !progress.isDone
  }

  /// Something to be right about was answered.
  var isJudged: Bool {
    switch turn.move {
    case .look, .tool: false
    default: progress.missed || progress.isDone
    }
  }

  /// The question and its answers sit together: in the bar on a phone, right over the thumb, and
  /// under the drawing where the screen is wide.
  var isAnsweredInBar: Bool {
    switch turn.move {
    case .build, .pick, .type: true
    case .look, .set, .tap, .tool: false
    }
  }

  @MainActor
  func press(_ id: String) {
    press(turn.adding(id, to: done), shown: false)
  }

  /// The app does the turn from where the learner left it.
  @MainActor
  func showMe() {
    press(done.presses + turn.finishing(done), shown: true)
  }

  @MainActor
  private func press(_ presses: [String], shown: Bool) {
    let isOpen = if case .look = turn.move { !isPast && !progress.isDone } else { isWaiting }
    guard isOpen else { return }
    var next = work
    next.presses[turn.id] = presses
    if shown { next.shown.append(turn.id) }
    save(next, false)

    let after = turn.progress(next.work(on: turn))
    guard isWaiting, after.isDone || after.missed else { return }
    Sounds.shared.play(after.isDone ? .right : .miss, silent: silent)
    announce(after, shown: shown)
  }

  /// What a field holds before it's sent, or where a control stands before it rests.
  @MainActor
  func type(_ text: String) {
    guard isWaiting, text != typing else { return }
    var next = work
    next.typing[turn.id] = text
    save(next, true)
  }

  @MainActor
  func next() {
    if index < work.at {
      rereadNext()
    } else if isReviewing || index == guide.turns.count - 1 {
      finish(work)
    } else {
      var next = work
      next.at = index + 1
      save(next, false)
    }
  }

  static func verdict(_ progress: TurnProgress, shown: Bool) -> LessonVerdict {
    if progress.missed { return .notQuite }
    return shown ? .guess(isRight: false) : .correct
  }

  /// The answer the app gave, when it was one to press or type.
  var given: (text: String, isCode: Bool)? {
    switch turn.move {
    case .pick(let pick):
      pick.options.first(where: \.isCorrect).map { ($0.text, pick.isCode) }
    case .type(let typed):
      (Self.exactly(typed.accepts.value, unit: typed.unit), false)
    case .build, .look, .set, .tap, .tool: nil
    }
  }

  /// Every decimal of a right number, so it reads the same as in the reason under it.
  private static func exactly(_ value: Double, unit: String?) -> String {
    ActivityNumberFormat.format(
      value, unit: unit,
      digits: max(ActivityNumberFormat.fractionDigits(value), PressedNumber.decimals(value)))
  }

  @MainActor
  private func announce(_ progress: TurnProgress, shown: Bool) {
    var said = AttributedString(
      [
        String(localized: Self.verdict(progress, shown: shown).title),
        shown ? given.map { $0.isCode ? $0.text : LessonRichText.spoken($0.text) } : nil,
        progress.line.map { LessonRichText.spoken($0) },
      ].compactMap(\.self).joinedSentences())
    said.accessibilitySpeechAnnouncementPriority = .high
    AccessibilityNotification.Announcement(said).post()
  }
}

/// The parts of a drawing the learner can press now, by their ids.
struct GuideTaps {
  var places: [GuideMove.Option] = []
  /// Pressed already, and right.
  var found: [String] = []
  /// The last press, when it didn't fit.
  var wrong: String?
  var isLive = false
  var isNudged = false
  var press: @MainActor (String) -> Void = { _ in }

  func canTap(_ id: String) -> Bool {
    isLive && !found.contains(id) && places.contains { $0.id == id }
  }

  func shown(_ id: String, _ state: GuidePartState) -> GuidePartState {
    if wrong == id { return .wrong }
    return state == .plain && found.contains(id) ? .done : state
  }
}

extension GuidePlay {
  @MainActor
  func taps(isNudged: Bool) -> GuideTaps {
    guard case .tap(let tap) = turn.move else { return GuideTaps() }
    let progress = progress
    return GuideTaps(
      places: tap.places, found: progress.placed,
      wrong: progress.missed ? done.presses.last : nil, isLive: isWaiting, isNudged: isNudged,
      press: press)
  }
}

private struct Nudge: ViewModifier {
  let isNudged: Bool
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var swells = false

  func body(content: Content) -> some View {
    content
      .scaleEffect(swells ? 1.04 : 1)
      .onChange(of: isNudged) { _, isNudged in
        guard isNudged, !reduceMotion else { return }
        withAnimation(.easeOut(duration: 0.18)) {
          swells = true
        } completion: {
          withAnimation(.easeInOut(duration: 0.27)) { swells = false }
        }
      }
  }
}

extension View {
  /// What can be pressed swells once when nothing has been pressed for a while.
  func nudged(_ isNudged: Bool) -> some View {
    modifier(Nudge(isNudged: isNudged))
  }
}
