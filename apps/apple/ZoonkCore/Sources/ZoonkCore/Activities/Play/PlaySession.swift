import Foundation
import Observation

/// What the set asks the listener: the microphone's own listener, or a test's.
@MainActor
public protocol PlayEar: AnyObject {
  func setTarget(_ target: ListenTarget?)
  func pause()
  func resume()
}

/// Notes sounding together at a moment of the set's clock.
public struct PlayNote: Equatable, Sendable {
  public let at: Double
  public let lasts: Double
  public let midis: [Int]

  /// `at` in the past plays as soon as it can.
  public init(at: Double = 0, lasts: Double, midis: [Int]) {
    self.at = at
    self.lasts = lasts
    self.midis = midis
  }
}

@MainActor
public protocol PlaySpeaker: AnyObject {
  func click(at times: [Double])
  func play(_ notes: [PlayNote])
  func stop()
}

/// What help points at: `midi` is nil when nothing says which string or key it is.
public struct PlayHint: Hashable, Sendable {
  public let midi: Int?

  public func points(at midi: Int) -> Bool { self.midi == nil || self.midi == midi }
}

/// One hands-free set, from Start to its last note. It holds no clock, microphone or speaker:
/// `tick` tells it time passed and `hear` what the listener read. A port of the web's
/// `play-session.ts`, in seconds.
@MainActor
@Observable
public final class PlaySession {
  public enum Stage: Hashable, Sendable {
    case done, humming, idle, paused, playing, tuning

    public var isRunning: Bool { self == .humming || self == .playing || self == .tuning }
  }

  private static let targetLength = 1.2
  /// What the speaker played takes this long to leave the room.
  static let ring = 0.25

  public let score: PlayScore
  public private(set) var work: PlayWork
  public internal(set) var hint: PlayHint?
  /// From 0 to 1, how much of a held hum is in.
  public internal(set) var hummed = 0.0
  /// The app is making the sound, so it isn't listening.
  public private(set) var isSounding = false
  public internal(set) var stage = Stage.idle
  /// The step shown large, counting repeats.
  public internal(set) var step: Int
  /// Set while the part keeps time.
  public internal(set) var timeline: PlayTimeline?
  public internal(set) var tuning: PlayTuning?

  @ObservationIgnored let now: () -> Double
  @ObservationIgnored let speaker: any PlaySpeaker
  @ObservationIgnored private weak var ear: (any PlayEar)?
  /// The learner is done with the tuner, in tune or not.
  @ObservationIgnored private let onTuned: () -> Void
  /// Help plays this part along with the learner. The next one is listened to again.
  private var isHelpedAlong = false
  @ObservationIgnored private var phase: (any PlayPhase)?
  @ObservationIgnored private var passedInRow = 0
  @ObservationIgnored private var lastHeard: (at: Double, sound: PlayStep.Sound)?
  @ObservationIgnored private var playsUntil = 0.0
  @ObservationIgnored private var speaksUntil = 0.0

  public init(
    score: PlayScore, work: PlayWork, speaker: any PlaySpeaker, now: @escaping () -> Double,
    onTuned: @escaping () -> Void = {}
  ) {
    self.score = score
    self.work = work
    self.speaker = speaker
    self.now = now
    self.onTuned = onTuned
    step = 0
    rewind()
    if work.isPlayedOut(score) { stage = .done }
  }

  public var part: PlayScore.Part { score.parts[work.part] }
  public var marks: [PlayMark] { work.marks[work.part] }
  /// The app plays: to the end of the set, or only for a part that needed help.
  public var isAlong: Bool { work.isAlong || isHelpedAlong }

  /// From the tap that starts it or goes on. With no `ear`, the app plays and the learner joins in.
  public func start(ear: (any PlayEar)?, tunes: Bool = false) {
    self.ear = ear
    passedInRow = 0
    lastHeard = nil
    isHelpedAlong = false
    work.isAlong = ear == nil
    work.listened = work.listened || ear != nil
    rewind()

    if ear != nil, tunes, strings != nil {
      tune()
    } else if ear != nil, score.instrument.drawing == .height, work.transpose == nil {
      settle()
      phase = HummingPhase(session: self)
    } else {
      goOn()
    }
  }

  public func pause() {
    settle()
    ear = nil
    rewind()
    stage = .paused
  }

  public func playAlong() {
    ear = nil
    isHelpedAlong = false
    work.isAlong = true
    goOn()
  }

  /// A part on the beat is played in one go, so one that stopped midway starts over.
  private func rewind() {
    if !isAlong, part.pace == .beat, marks.count < part.sequence.count { setMarks([]) }
    step = marks.count
  }

  public func tune() {
    guard let strings, ear != nil else { return }
    settle()
    phase = TuningPhase(session: self, strings: strings)
  }

  /// Leaves the tuner for the set, tuned or not.
  public func finishTuning() {
    onTuned()
    goOn()
  }

  /// `events` are on the set's own clock, and `midi` is the steady pitch now, if any.
  public func hear(_ events: [ListenerEvent], midi: Double?) {
    if ear != nil, !isSounding, !isAlong {
      phase?.hear(events, midi: midi, at: now())
    }
  }

  public func tick() {
    let now = now()

    if isSounding {
      guard now >= soundsUntil else { return }
      hush()
    }

    phase?.tick(now)
  }

  /// The device reads the screen aloud, so nothing is judged until `finishSpeaking()`, or `limit`
  /// seconds at most. A part that keeps time goes on.
  public func beginSpeaking(atMost limit: Double) {
    guard ear != nil, stage.isRunning, timeline == nil else { return }
    speaksUntil = now() + limit
    startSounding()
  }

  public func finishSpeaking() {
    speaksUntil = min(speaksUntil, now() + Self.ring)
  }

  private var strings: [Int]? {
    switch score.instrument.drawing {
    case .frets(let strings), .string(let strings): strings.map(\.midi)
    default: nil
    }
  }

  /// Goes to whatever comes after the marks so far.
  func goOn() {
    settle()
    let steps = part.sequence

    guard steps.indices.contains(marks.count) else {
      finishPart()
      return
    }

    let step = steps[marks.count]
    stage = .playing

    if isAlong || part.pace == .beat {
      phase = TimedPhase(session: self)
    } else if step.isRest {
      setMarks(marks + [.rest])
      goOn()
    } else {
      // A bowed, blown or sung note swells as it's held, and each swell sounds like a new one, so a
      // sound asked for twice in a row has to begin again.
      let heldUntil = lastHeard.flatMap { $0.sound == step.sound ? $0.at + 0.3 : nil }
      phase = WaitingPhase(session: self, step: step, notBefore: heldUntil ?? 0)
    }
  }

  func finishStep(_ step: PlayStep, _ outcome: PlayMark) {
    lastHeard = outcome == .heard ? (now(), step.sound) : nil
    passedInRow = outcome == .helped ? passedInRow + 1 : 0
    setMarks(marks + [outcome])

    if passedInRow >= score.limits.help.switchAfterPassed {
      isHelpedAlong = true
      ear?.pause()
    }

    goOn()
  }

  private func finishPart() {
    if work.part + 1 < score.parts.count {
      work.part += 1
      step = 0
      passedInRow = 0

      if isHelpedAlong {
        isHelpedAlong = false
        ear?.resume()
      }

      goOn()
    } else {
      ear = nil
      stage = .done
    }
  }

  func setMarks(_ next: [PlayMark]) {
    if next != marks { work.marks[work.part] = next }
  }

  func transpose(to midi: Double) {
    work.transpose = Int(midi.rounded()) - part.tonicMidi
  }

  func listen(for target: ListenTarget?) {
    ear?.setTarget(target)
  }

  /// Plays what the learner is asked for.
  func show(_ midis: [Int]) {
    let now = now()
    speaker.play([PlayNote(at: now, lasts: Self.targetLength, midis: midis)])
    sound(until: now + Self.targetLength + Self.ring)
  }

  /// Pauses the listener while the app sounds, so it never hears itself.
  func sound(until: Double) {
    playsUntil = until
    startSounding()
  }

  var soundsUntil: Double { max(playsUntil, speaksUntil) }

  private func startSounding() {
    if !isSounding {
      isSounding = true
      ear?.pause()
    }
  }

  private func hush() {
    playsUntil = 0
    speaksUntil = 0

    if isSounding {
      isSounding = false
      // While the app plays a part, the ear stays closed between its notes too.
      if !isAlong { ear?.resume() }
    }
  }

  /// Clears what the last phase showed or sounded.
  private func settle() {
    phase = nil
    speaker.stop()
    hush()
    hint = nil
    hummed = 0
    timeline = nil
    tuning = nil
  }
}

/// One thing the learner does: tuning, humming, a step that waits or a part that keeps time.
@MainActor
protocol PlayPhase: AnyObject {
  /// Each event's own `at` is when it started, on the same clock as `now`.
  func hear(_ events: [ListenerEvent], midi: Double?, at now: Double)
  func tick(_ now: Double)
}

/// What a long silence asks for: the app plays the target once, and much later the set pauses.
struct QuietWait {
  enum Ask { case pause, show }

  let help: PlayScore.Limits.Help
  var since: Double
  private var isShown = false

  init(help: PlayScore.Limits.Help, since: Double) {
    self.help = help
    self.since = since
  }

  mutating func heard(at: Double) {
    since = max(since, at)
  }

  mutating func next(_ now: Double) -> Ask? {
    let quietMs = (now - since) * 1000
    if quietMs >= Double(help.pauseAfterMs) { return .pause }
    if isShown || quietMs < Double(help.playAfterMs) { return nil }
    isShown = true
    return .show
  }
}
