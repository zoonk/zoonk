import Foundation

/// A step that waits to be played. A miss is never shown: enough of them bring help, then let it
/// pass.
final class WaitingPhase: PlayPhase {
  /// What still rings, or a hand on its way, isn't a try at the new step.
  private static let settling = 0.6

  private unowned let session: PlaySession
  private let step: PlayStep
  /// Set when the last step asked for this same sound: one that began before this is still that one.
  private let notBefore: Double
  private let midis: [Int]
  private let since: Double
  private var missing: [[Int]] = []
  private var quiet: QuietWait

  init(session: PlaySession, step: PlayStep, notBefore: Double) {
    self.session = session
    self.step = step
    self.notBefore = notBefore
    let transpose = session.work.transpose
    midis = step.midis(transpose: transpose ?? 0)
    session.listen(for: step.target(transpose: transpose))
    session.step = session.marks.count

    // A singer has no key to press, so each note is sung after the app plays it.
    if session.score.instrument.drawing == .height {
      session.show(midis)
    }

    since = session.isSounding ? session.soundsUntil : session.now()
    quiet = QuietWait(help: session.score.limits.help, since: since)
  }

  func hear(_ events: [ListenerEvent], midi: Double?, at now: Double) {
    let help = session.score.limits.help

    for event in events {
      quiet.heard(at: event.at)

      if let outcome = outcome(of: event, passAfter: help.passAfterTries) {
        session.finishStep(step, outcome)
        return
      }
    }

    if missing.count >= help.hintAfterTries {
      let hint = step.hint(missing: missing)
      if hint != session.hint { session.hint = hint }
    }
  }

  private func outcome(of event: ListenerEvent, passAfter: Int) -> PlayWork.Mark? {
    if case .start = event { return nil }
    if event.at < notBefore { return nil }
    if event.matches(session.score.limits) { return .heard }
    if event.at - since < Self.settling { return nil }

    if case .chord(let check, _, _) = event {
      missing.append(check.missing)
    } else {
      missing.append([])
    }

    return missing.count >= passAfter ? .helped : nil
  }

  func tick(_ now: Double) {
    switch quiet.next(now) {
    case .pause: session.pause()
    case .show: session.show(midis)
    case nil: break
    }
  }
}

/// A part that keeps time: the music goes on, and each step is heard in its own moment or not.
final class TimedPhase: PlayPhase {
  /// The microphone opens at least this long before the first note, however fast the count was.
  private static let opening = 0.06
  /// The learner's last note gets this long to be heard.
  private static let tail = 0.4

  private unowned let session: PlaySession
  private let before: [PlayWork.Mark]
  private let steps: [PlayStep]
  private let timeline: PlayTimeline
  private let isAlong: Bool
  private var heard: Set<Int> = []
  private var started: Set<Int> = []
  private var open: Int

  init(session: PlaySession) {
    self.session = session
    before = session.marks
    steps = session.part.sequence
    isAlong = session.isAlong
    open = before.count
    let limits = session.score.limits
    let timeline = PlayTimeline(
      part: session.part, from: before.count, early: Double(limits.earlyMs) / 1000,
      now: session.now())
    self.timeline = timeline
    session.listen(for: steps[open].target(transpose: session.work.transpose))
    session.step = open
    session.timeline = timeline
    session.speaker.click(at: timeline.clicks)

    if isAlong {
      let transpose = session.work.transpose ?? 0
      session.speaker.play(
        steps.indices[open...].filter { !steps[$0].isRest }.map { index in
          PlayNote(
            at: timeline.starts[index], lasts: steps[index].beats * timeline.beat,
            midis: steps[index].midis(transpose: transpose))
        })
    } else if let lastClick = timeline.clicks.last {
      session.sound(
        until: min(lastClick + PlaySession.ring, timeline.starts[open] - Self.opening))
    }
  }

  private func mark(_ index: Int) -> PlayWork.Mark {
    if steps[index].isRest { return .rest }
    if isAlong { return .along }
    return heard.contains(index) ? .heard : .missed
  }

  /// Up to the last step whose moment is over, or that was already heard.
  private func marks(at now: Double, isOver: Bool) -> [PlayWork.Mark] {
    let current = timeline.step(at: now, by: isAlong ? \.starts : \.opens)
    let until = isOver || heard.contains(current) ? current + 1 : current
    return (timeline.from..<until).map(mark)
  }

  func hear(_ events: [ListenerEvent], midi: Double?, at now: Double) {
    let current = timeline.step(at: now, by: \.opens)

    for event in events {
      if case .start(let at) = event {
        started.insert(timeline.step(at: at, by: \.opens))
      } else if event.matches(session.score.limits) {
        heard.insert(current)
      }
    }

    // The listener won't name a note struck again while it still rings, so its start and pitch say
    // it.
    if let midi, started.contains(current),
      steps[current].isPitch(midi, transpose: session.work.transpose)
    {
      heard.insert(current)
    }
  }

  func tick(_ now: Double) {
    // The app's own last note leaves the room before the next part is listened to.
    let isOver = now >= timeline.endsAt + (isAlong ? PlaySession.ring : Self.tail)
    session.setMarks(before + marks(at: now, isOver: isOver))

    if isOver {
      session.goOn()
      return
    }

    let opened = timeline.step(at: now, by: \.opens)

    if opened != open {
      open = opened
      session.listen(for: steps[open].target(transpose: session.work.transpose))
    }

    let shown = timeline.step(at: now, by: \.shows)
    if shown != session.step { session.step = shown }
  }
}

final class TuningPhase: PlayPhase {
  private unowned let session: PlaySession
  private let strings: [Int]
  private var quiet: QuietWait

  init(session: PlaySession, strings: [Int]) {
    self.session = session
    self.strings = strings
    let now = session.now()
    quiet = QuietWait(help: session.score.limits.help, since: now)
    session.listen(for: nil)
    session.stage = .tuning
    session.tuning = PlayTuning(
      strings: strings, inTuneCents: session.score.limits.inTuneCents, now: now)
  }

  func hear(_ events: [ListenerEvent], midi: Double?, at now: Double) {
    guard var tuning = session.tuning else { return }
    let before = tuning
    tuning.read(midi, at: now)

    if midi != nil { quiet.heard(at: now) }
    guard tuning != before else { return }

    if tuning.current != before.current {
      quiet = QuietWait(help: session.score.limits.help, since: now)
    }

    session.tuning = tuning
    if tuning.isDone { session.finishTuning() }
  }

  func tick(_ now: Double) {
    switch quiet.next(now) {
    case .pause: session.pause()
    case .show: session.show([strings[session.tuning?.current ?? 0]])
    case nil: break
    }
  }
}

/// Takes a set's key from the first note the learner holds, whichever is comfortable.
final class HummingPhase: PlayPhase {
  private static let hold = 0.7

  private unowned let session: PlaySession
  private var quiet: QuietWait
  private var since: Double?

  init(session: PlaySession) {
    self.session = session
    quiet = QuietWait(help: session.score.limits.help, since: session.now())
    session.listen(for: nil)
    session.stage = .humming
  }

  func hear(_ events: [ListenerEvent], midi: Double?, at now: Double) {
    guard let midi else {
      since = nil
      if session.hummed > 0 { session.hummed = 0 }
      return
    }

    quiet.heard(at: now)
    let began = since ?? now
    since = began

    if now - began >= Self.hold {
      session.transpose(to: midi)
      session.goOn()
    } else {
      session.hummed = (now - began) / Self.hold
    }
  }

  func tick(_ now: Double) {
    if quiet.next(now) == .pause { session.pause() }
  }
}
