import SwiftUI

/// Plays one screen on the lesson's drawing. The store keeps it while the lesson is open, so a fold
/// or a rotation doesn't stop a film, and going back shows the screen as they left it.
@MainActor
@Observable
final class DrawnPlayer {
  enum Screen: Equatable {
    case trying(DrawnTrying)
    case watching(DrawnWatching)
  }

  struct Held: Equatable {
    let move: DrawingMove
    let track: DrawingTrack
    let from: Double
    var at: Double
  }

  private struct Running {
    let motion: DrawingMotion
    let start: Date
  }

  /// A change the finger or the press makes before the film.
  private static let settling = 0.32
  private static let changing = 0.48
  /// What came out rests on the screen a moment before its words come.
  private static let rest = 0.25

  let book: DrawingBook
  private(set) var screen: Screen
  private(set) var held: Held?
  private var running: Running?
  private(set) var isMoving = false
  private var soundsEnabled = true
  /// They've had a finger on it or tried it, so nothing has to show them how anymore.
  private(set) var hasTouched = false
  @ObservationIgnored private var task: Task<Void, Never>?
  /// A drag is no tap, so the lesson hears here that the learner acted.
  @ObservationIgnored var touched: (@MainActor () -> Void)?
  @ObservationIgnored var finished: (@MainActor () -> Void)?
  @ObservationIgnored var missed: (@MainActor () -> Void)?

  /// Done on an earlier visit.
  let isPast: Bool

  init?(_ step: LessonStep, isPast: Bool, book: DrawingBook) {
    switch step.drawnExplanation {
    case .watch(let watch): screen = .watching(DrawnWatching(watch, isSeen: isPast))
    case .attempt(let attempt): screen = .trying(DrawnTrying(attempt, isPast: isPast))
    case .still, .tool, .uses, nil: return nil
    }
    self.book = book
    self.isPast = isPast
  }

  var isDone: Bool {
    switch screen {
    case .trying(let trying): trying.isDone
    case .watching(let watching): watching.isSeen
    }
  }

  /// While it runs, only looking makes sense, so the way back waits too.
  var isBusy: Bool {
    switch screen {
    case .trying(let trying): trying.isBusy
    case .watching(let watching): watching.isRunning
    }
  }

  var press: String {
    switch screen {
    case .trying(let trying): trying.attempt.press
    case .watching(let watching): watching.watch.press
    }
  }

  var place: Int {
    switch screen {
    case .trying(let trying): trying.place
    case .watching(let watching):
      watching.isRunning || watching.isSeen ? watching.watch.place : watching.watch.start
    }
  }

  var moves: [DrawingMove] {
    guard case .trying(let trying) = screen, trying.canMove else { return [] }
    return book.places[trying.place].moves.filter(trying.allows)
  }

  /// Whether this screen is one to touch. A watch, and a try with nothing to move, are looked at.
  var isTouched: Bool {
    guard case .trying(let trying) = screen, !trying.isSet else { return false }
    return book.places[trying.attempt.start].moves.contains(where: trying.allows)
  }

  /// The film has left its thing somewhere else, so nothing points at it until it's touched again.
  var hasRun: Bool {
    guard case .trying(let trying) = screen else { return false }
    return trying.answer != nil
  }

  /// What the drawing shows, once nothing is left to play.
  var label: String? {
    if case .watching(let watching) = screen {
      return book.label(of: place, hasRun: watching.isSeen)
    }
    return book.label(of: place, hasRun: hasRun)
  }

  /// Where each thing is to touch: where the film left it, or where it was when the drawing doesn't
  /// have it there anymore.
  func spot(of move: DrawingMove) -> DrawingBook.Spot? {
    let ended = book.end(of: place).spots
    let isAllThere = book.places[place].moves.allSatisfy { ended[$0.id] != nil }
    return (hasRun && isAllThere ? ended : book.start(of: place).spots)[move.id]
  }

  /// The words the screen's text sets in bold, while there's nothing moving to look at.
  var marks: Set<String> {
    guard case .watching(let watching) = screen, !watching.isRunning else { return [] }
    return Set(watching.isSeen ? watching.watch.afterMarks : watching.watch.marks)
  }

  /// The drawing as this screen shows it.
  func shown(at date: Date) -> [PaintedShape] {
    isTouched ? shapes(at: date) : book.plain(shapes(at: date))
  }

  private func shapes(at date: Date) -> [PaintedShape] {
    if let held { return held.shapes(in: book) }
    if let running {
      return isMoving
        ? running.motion.shapes(at: date.timeIntervalSince(running.start)) : running.motion.end
    }
    return resting
  }

  private var resting: [PaintedShape] {
    switch screen {
    case .trying(let trying):
      trying.answer == nil ? book.start(of: trying.place).shapes : book.end(of: trying.place).shapes
    case .watching(let watching):
      watching.isSeen
        ? book.end(of: watching.watch.place).shapes : book.start(of: watching.watch.start).shapes
    }
  }

  func press(soundsEnabled: Bool) {
    self.soundsEnabled = soundsEnabled
    touch()

    switch screen {
    case .watching(var watching):
      let isAgain = watching.isSeen
      guard watching.press() else { return }
      let watch = watching.watch
      screen = .watching(watching)
      var steps: [DrawingMotion.Step] = []

      if isAgain {
        steps.append(
          .init(
            book.start(of: watch.start).shapes, seconds: Self.settling * watching.pace))
      }
      if watch.start != watch.place {
        steps.append(
          .init(book.start(of: watch.place).shapes, seconds: Self.changing * watching.pace))
      }

      let film = book.film(of: watch.place, pace: watching.pace)
      run(steps + film, then: 0)
    case .trying(var trying):
      guard trying.press() else { return }
      screen = .trying(trying)
      runFilm(of: trying)
    }
  }

  func seeAgain(soundsEnabled: Bool) {
    self.soundsEnabled = soundsEnabled

    guard case .trying(var trying) = screen else { return press(soundsEnabled: soundsEnabled) }
    guard trying.seeAgain() else { return }
    screen = .trying(trying)
    runFilm(of: trying)
  }

  func move(to place: Int, soundsEnabled: Bool) {
    self.soundsEnabled = soundsEnabled
    let before = shapes(at: .now)
    held = nil
    touch()
    guard case .trying(var trying) = screen else { return }

    if place != trying.place {
      trying.move(to: place)
      screen = .trying(trying)
      if let label { announcePolitely(label) }
    }

    run([.init(resting, seconds: Self.settling)], from: before, then: nil)
  }

  func hold(_ move: DrawingMove, movedBy offset: CGSize) {
    guard let track = held?.track ?? book.track(of: move) else { return }

    if held == nil {
      hasTouched = true
      stop()
      let at = stop(of: move, on: track)
      held = Held(move: move, track: track, from: at, at: at)
    }

    if let from = held?.from { held?.at = track.place(from: from, movedBy: offset) }
  }

  /// Letting go settles it on the nearest stop, and a call or a gesture that takes the finger away
  /// leaves it as it was.
  func letGo(isSet: Bool, soundsEnabled: Bool) {
    guard let held else { return }
    let to = isSet ? held.move.stops?[Int(held.at.rounded())].to : nil
    move(to: to ?? place, soundsEnabled: soundsEnabled)
  }

  /// Which of its stops a dragged thing is at.
  func stop(of move: DrawingMove, on track: DrawingTrack) -> Double {
    if let index = move.stops?.firstIndex(where: { $0.to == place }) { return Double(index) }
    guard let spot = book.start(of: place).spots[move.id] else { return 0 }
    return track.place(nearest: CGPoint(x: spot.frame.midX, y: spot.frame.midY))
  }

  /// With nothing on it to move, a tap anywhere on the drawing does what the button does.
  func tap(soundsEnabled: Bool) {
    guard !isTouched else { return }

    if isDone {
      seeAgain(soundsEnabled: soundsEnabled)
    } else {
      press(soundsEnabled: soundsEnabled)
    }
  }

  /// They left the screen, so nothing goes on by itself behind it, and a film cut short isn't seen.
  func leave() {
    held = nil
    stop()

    switch screen {
    case .watching(var watching):
      watching.interrupt()
      screen = .watching(watching)
    case .trying(var trying):
      trying.interrupt()
      screen = .trying(trying)
    }
  }

  private func touch() {
    hasTouched = true
    touched?()
  }

  private func runFilm(of trying: DrawnTrying) {
    let film = book.film(of: trying.place, pace: trying.pace)
    run(film, from: book.start(of: trying.place).shapes, then: Self.rest)
  }

  private func stop() {
    task?.cancel()
    task = nil
    running = nil
    isMoving = false
  }

  /// Everything is just there for whoever asked for less motion. `rest`: how long after the film
  /// what came out is said; nil when it only moves.
  private func run(
    _ steps: [DrawingMotion.Step], from shapes: [PaintedShape]? = nil, then rest: Double?
  ) {
    let motion = DrawingMotion(from: shapes ?? self.shapes(at: .now), steps)
    let isStill = UIAccessibility.isReduceMotionEnabled
    stop()
    running = Running(motion: motion, start: .now)
    isMoving = !isStill

    task = Task { [weak self] in
      if !isStill {
        var at = 0.0

        for (start, sound) in motion.sounds {
          guard (try? await Task.sleep(for: .seconds(start - at))) != nil, let self else { return }
          at = start
          Sounds.shared.play(sound, silent: !soundsEnabled)
        }

        guard (try? await Task.sleep(for: .seconds(motion.seconds - at))) != nil else { return }
        self?.isMoving = false
      }

      if let rest {
        guard (try? await Task.sleep(for: .seconds(isStill ? 0.04 : rest))) != nil else { return }
        await self?.finish()
      }

      if !Task.isCancelled { self?.running = nil }
    }
  }

  private func finish() async {
    switch screen {
    case .watching(var watching):
      watching.finish()
      screen = .watching(watching)
    case .trying(var trying):
      let isTry = trying.phase != .seeingAgain
      trying.finish()
      screen = .trying(trying)

      if trying.answer?.tone == .right, isTry {
        Sounds.shared.play(.right, silent: !soundsEnabled)
      }

      if trying.answer?.tone == .almost, isTry { missed?() }
    }

    if isDone { finished?() }
  }
}

extension DrawnPlayer.Held {
  fileprivate func shapes(in book: DrawingBook) -> [PaintedShape] {
    guard let stops = move.stops else { return [] }
    let index = min(stops.count - 1, max(0, Int(at)))
    let next = min(stops.count - 1, index + 1)
    return DrawingBlend(
      from: book.start(of: stops[index].to).shapes, to: book.start(of: stops[next].to).shapes
    ).shapes(at: at - Double(index))
  }
}
