import Observation
import QuartzCore
import SwiftUI

extension InstrumentMicrophone: PlayEar {}

/// One set on this device: its microphone, its speaker, the screen kept on, and letting all three
/// go. The screen that shows the set keeps it above anything a fold or a resize draws again.
@MainActor
@Observable
final class PlaySet {
  private static let tick = Duration.milliseconds(40)
  private static let shownLevels = 200

  let score: PlayScore
  private(set) var session: PlaySession
  private(set) var isOpening = false
  private(set) var problem: MicrophoneProblem?
  /// How loud the instrument has been, from 0 to 1, the latest last.
  private(set) var levels: [Double] = []

  /// Mid-part, the next sound brings the next work in a moment.
  @ObservationIgnored var onWork: ((_ work: PlayWork, _ isMidPart: Bool) -> Void)?
  @ObservationIgnored var onDone: ((PlayWork) -> Void)?

  @ObservationIgnored private let microphone = InstrumentMicrophone()
  @ObservationIgnored private let sound: InstrumentSound
  @ObservationIgnored private var opening: Task<Void, Never>?
  @ObservationIgnored private var clock: Task<Void, Never>?
  @ObservationIgnored private var saved: (work: PlayWork, isMidPart: Bool)?
  @ObservationIgnored private var isReported = false

  init(score: PlayScore, work: PlayWork?) {
    let sound = InstrumentSound(score.instrument)
    self.score = score
    self.sound = sound
    session = Self.session(score, work.flatMap { $0.fits(score) ? $0 : nil }, sound)
  }

  /// Takes newer work that came after the set was opened, unless the learner already started.
  func restore(_ work: PlayWork?) -> Bool {
    guard session.stage == .idle, !isOpening, let work, work.fits(score), work != session.work
    else { return false }
    session = Self.session(score, work, sound)
    return true
  }

  private static func session(_ score: PlayScore, _ work: PlayWork?, _ sound: InstrumentSound)
    -> PlaySession
  {
    PlaySession(
      score: score, work: work ?? PlayWork(score), speaker: sound, now: CACurrentMediaTime,
      onTuned: { TunedStrings.keep(score.instrument) })
  }

  /// The tune being played, which names the screen in place of the lesson.
  var tune: String? { session.part.title }
  var hasStrings: Bool { TunedStrings.apply(to: score.instrument) }
  var canTune: Bool { hasStrings && !session.isAlong && session.stage == .playing }
  /// The steady pitch now, for a singer's dot.
  var pitch: Double? { microphone.reading?.midi }

  /// What's playing stops first: a set the app plays closes the microphone as it opens, and the
  /// change of route would read as headphones pulled out.
  func start(along: Bool = false, again: Bool = false) {
    if session.stage.isRunning {
      session.pause()
    }

    letGo()
    sound.audio.close()
    isOpening = true
    isReported = false
    problem = nil

    if again {
      session = Self.session(score, nil, sound)
    }

    sound.audio.onInterruption = { [weak self] in self?.lostSound() }
    opening = Task { [weak self, microphone] in
      if !along {
        await microphone.open(
          onEvents: { [weak self] in self?.heard($0) }, onEnded: { [weak self] in self?.pause() })
      }

      guard !Task.isCancelled, let self else { return }

      if case .failedToStart(let problem) = microphone.status {
        self.problem = problem
      }

      if microphone.status == .listening {
        ListenedOnDevice.keep()
      }

      isOpening = false
      session.start(
        ear: microphone.status == .listening ? microphone : nil,
        tunes: TunedStrings.areDue(score.instrument))
      run()
    }
  }

  func pause() {
    if session.stage.isRunning {
      session.pause()
    }

    letGo()
    follow()
  }

  func playAlong() {
    if session.stage.isRunning {
      session.playAlong()
      follow()
    } else {
      start(along: true)
    }
  }

  func tuneAgain() {
    session.tune()
  }

  func skipTuning() {
    session.finishTuning()
    follow()
  }

  /// The screen is gone.
  func leave() {
    pause()
  }

  private func letGo() {
    opening?.cancel()
    opening = nil
    isOpening = false
    microphone.close()
  }

  /// A call, or headphones pulled out while the app plays. Headphones that come or go while it only
  /// listens change nothing.
  private func lostSound() {
    if session.isAlong || (session.timeline != nil && session.isSounding) {
      pause()
    }
  }

  private func heard(_ events: [ListenerEvent]) {
    guard let start = microphone.hostTime(at: 0) else { return }
    session.hear(events.map { $0.placed(from: start) }, midi: pitch)
    follow()
  }

  private func run() {
    clock?.cancel()
    levels = []
    follow()
    clock = Task { [weak self] in
      var count = 0

      while !Task.isCancelled, let self, session.stage.isRunning {
        session.tick()
        session.hear([], midi: pitch)
        count += 1
        // The bars move half as often as the set listens.
        if count.isMultiple(of: 2) { readLevel() }
        follow()
        try? await Task.sleep(for: Self.tick)
      }
    }
  }

  private func readLevel() {
    guard !session.isAlong, !session.isSounding else { return }
    let db = microphone.reading?.level.db ?? -60
    let loudness = min(max((db + 60) / 45, 0), 1)
    levels = (levels + [loudness * loudness]).suffix(Self.shownLevels)
  }

  /// Lets go of what the set doesn't need anymore, keeps its place, and says when it's over.
  private func follow() {
    let stage = session.stage
    let isRunning = stage.isRunning
    UIApplication.shared.isIdleTimerDisabled = isRunning

    if !isRunning || session.work.isAlong {
      microphone.close()
    }

    // A set only opened again keeps nothing: that would count as work, and keep out newer notes.
    if stage != .idle, session.work.hasStarted {
      let isMidPart = isRunning && session.work.part == saved?.work.part

      if session.work != saved?.work || (saved?.isMidPart == true && !isMidPart) {
        saved = (session.work, isMidPart)
        onWork?(session.work, isMidPart)
      }
    }

    if !isRunning {
      clock?.cancel()
      clock = nil
      // Another app's music comes back while the learner reads the result or takes a break.
      sound.audio.close()
    }

    if stage == .done, !isReported {
      isReported = true
      onDone?(session.work)
    }
  }
}

/// The instrument's own kind of sound, on the clock the set runs by.
@MainActor
final class InstrumentSound: PlaySpeaker {
  /// A chord sounds as one stroke across the strings, not as a block.
  private static let strum = 0.02
  private static let ahead = 0.03

  let audio = MusicAudio()
  private let voice: MusicInstrument

  init(_ instrument: PlayScore.Instrument) {
    // General MIDI: keys come first, then what's plucked; organs, the accordion, and everything
    // bowed, blown or sung hold their notes.
    voice =
      switch instrument.program {
      case ..<16: .piano
      case 24..<40: .guitar
      default: .held
      }
  }

  func click(at times: [Double]) {
    audio.click(times.map { (.beat, $0) })
  }

  func play(_ notes: [PlayNote]) {
    guard !notes.isEmpty, let soonest = audio.soonestHeardTime() else { return }
    let start = soonest + Self.ahead
    let sounds = notes.flatMap { note in
      note.midis.enumerated().map { index, midi in
        MusicSound(
          at: max(note.at - start, 0) + Double(index) * Self.strum, midi: midi,
          duration: note.lasts)
      }
    }
    audio.play(sounds, on: voice, from: start)
  }

  func stop() {
    audio.stop()
  }
}

/// Whether a set has listened here yet: until one has, its bridge says what the microphone is for.
/// The system's own permission doesn't tell, since speaking exercises ask for it too.
enum ListenedOnDevice {
  static let key = "listenedOnDevice"

  static func keep() {
    UserDefaults.standard.set(true, forKey: key)
  }
}

/// Strings hold through a day's practice, and drift by the next.
enum TunedStrings {
  private static let holds: TimeInterval = 12 * 60 * 60

  private static func key(_ instrument: PlayScore.Instrument) -> String {
    "tunedStrings:\(instrument.id)"
  }

  static func apply(to instrument: PlayScore.Instrument) -> Bool {
    switch instrument.drawing {
    case .frets, .string: true
    default: false
    }
  }

  static func areDue(_ instrument: PlayScore.Instrument) -> Bool {
    let tunedAt = UserDefaults.standard.double(forKey: key(instrument))
    return apply(to: instrument) && Date.now.timeIntervalSince1970 - tunedAt > holds
  }

  static func keep(_ instrument: PlayScore.Instrument) {
    UserDefaults.standard.set(Date.now.timeIntervalSince1970, forKey: key(instrument))
  }
}
