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
  /// A chord is judged this long after it's strummed, so it isn't marked as missed sooner.
  private static let chordVerdict = 0.65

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
    listen(to: steps[open])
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

  /// A rest asks for nothing, so the chord before it can still get its answer.
  private func listen(to step: PlayStep) {
    if let target = step.target(transpose: session.work.transpose, inTime: true) {
      session.listen(for: target)
    }
  }

  private func mark(_ index: Int) -> PlayWork.Mark {
    if steps[index].isRest { return .rest }
    if isAlong { return .along }
    return heard.contains(index) ? .heard : .missed
  }

  /// When a step can't be heard anymore.
  private func closes(_ index: Int) -> Double {
    guard steps.indices.contains(index + 1) else { return .infinity }
    if isAlong { return timeline.starts[index + 1] }
    if case .chord = steps[index].sound { return timeline.opens[index + 1] + Self.chordVerdict }
    return timeline.opens[index + 1]
  }

  /// Up to the first step that isn't heard and still could be.
  private func marks(at now: Double, isOver: Bool) -> [PlayWork.Mark] {
    (timeline.from..<steps.count)
      .prefix { isOver || heard.contains($0) || now >= closes($0) }
      .map(mark)
  }

  func hear(_ events: [ListenerEvent], midi: Double?, at now: Double) {
    let current = timeline.step(at: now, by: \.opens)

    for event in events {
      if case .start(let at) = event {
        started.insert(timeline.step(at: at, by: \.opens))
      } else if event.matches(session.score.limits) {
        // A chord's answer can come once the next one is already due.
        if case .chord = event {
          heard.insert(timeline.step(at: event.at, by: \.opens))
        } else {
          heard.insert(current)
        }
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
      listen(to: steps[open])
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
